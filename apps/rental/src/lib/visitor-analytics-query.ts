import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db';
import { CHANNEL_LABELS, type VisitorChannel } from '@/lib/visitor-source';
import { hktDayStartUtc } from '@/lib/visitor-log';
import {
  buildVisitWhere,
  type AppFilter,
  type DeviceFilter,
  type VisitorsRangeDays,
} from '@/lib/visitor-analytics';
import {
  humanVisitorMonitorWhere,
  sqlExcludeNonHumanAutomationUserAgents,
} from '@/lib/visitor-monitor-human';

const HUMAN_WHERE = humanVisitorMonitorWhere();

const CHANNEL_KEYS: VisitorChannel[] = [
  'direct',
  'search_engine',
  'social',
  'whatsapp_telegram',
  'other_site',
];

function mergeWhere(
  ...parts: (Prisma.SiteVisitWhereInput | undefined)[]
): Prisma.SiteVisitWhereInput {
  const clauses = parts.filter((p): p is Prisma.SiteVisitWhereInput => Boolean(p));
  if (clauses.length === 1) return clauses[0]!;
  return { AND: clauses };
}

/** Shared filter for analytics queries — exported for tests. */
export function deviceWhere(device: DeviceFilter): Prisma.SiteVisitWhereInput | undefined {
  if (device === 'all') return undefined;
  if (device === 'mobile') {
    return {
      OR: [{ deviceHint: { contains: 'Mobile' } }, { deviceHint: { contains: 'Tablet' } }],
    };
  }
  return {
    OR: [{ deviceHint: { contains: 'Desktop' } }, { deviceHint: null }],
  };
}

function humanRangeWhere(
  rangeStart: Date,
  app: AppFilter,
  device: DeviceFilter,
): Prisma.SiteVisitWhereInput {
  return mergeWhere(buildVisitWhere(rangeStart, app), HUMAN_WHERE, deviceWhere(device));
}

function rangeWhere(
  rangeStart: Date,
  app: AppFilter,
  device: DeviceFilter,
): Prisma.SiteVisitWhereInput {
  return mergeWhere(buildVisitWhere(rangeStart, app), deviceWhere(device));
}

function hktDayKeyFromDate(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function dayKeysForRange(rangeDays: VisitorsRangeDays): string[] {
  const todayStart = hktDayStartUtc();
  const keys: string[] = [];
  for (let i = rangeDays - 1; i >= 0; i--) {
    keys.push(hktDayKeyFromDate(new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000)));
  }
  return keys;
}

type RankRow = { label: string; count: number };

async function topPages(where: Prisma.SiteVisitWhereInput): Promise<RankRow[]> {
  const rows = await prisma.siteVisit.groupBy({
    by: ['path'],
    where,
    _count: { _all: true },
    orderBy: { _count: { path: 'desc' } },
    take: 10,
  });
  return rows.map((r) => ({ label: r.path, count: r._count._all }));
}

async function topReferrers(where: Prisma.SiteVisitWhereInput): Promise<RankRow[]> {
  const rows = await prisma.siteVisit.groupBy({
    by: ['entrySourceLabel'],
    where: {
      ...where,
      continuesVisit: false,
      entrySourceLabel: { not: null },
      entryChannel: { in: ['search_engine', 'social', 'whatsapp_telegram', 'other_site'] },
    },
    _count: { _all: true },
    orderBy: { _count: { entrySourceLabel: 'desc' } },
    take: 10,
  });
  return rows
    .filter((r) => r.entrySourceLabel)
    .map((r) => ({ label: r.entrySourceLabel!, count: r._count._all }));
}

async function channelBreakdown(where: Prisma.SiteVisitWhereInput) {
  const rows = await prisma.siteVisit.groupBy({
    by: ['entryChannel'],
    where: {
      ...where,
      continuesVisit: false,
      entryChannel: { not: null },
    },
    _count: { _all: true },
  });
  const counts = new Map<VisitorChannel, number>();
  for (const row of rows) {
    const key = row.entryChannel as VisitorChannel;
    if (CHANNEL_KEYS.includes(key)) {
      counts.set(key, (counts.get(key) || 0) + row._count._all);
    }
  }
  return CHANNEL_KEYS.map((key) => ({
    channel: key,
    label: CHANNEL_LABELS[key],
    count: counts.get(key) || 0,
  }));
}

function sqlDeviceClause(device: DeviceFilter): Prisma.Sql {
  if (device === 'mobile') {
    return Prisma.sql`AND ("deviceHint" LIKE '%Mobile%' OR "deviceHint" LIKE '%Tablet%')`;
  }
  if (device === 'desktop') {
    return Prisma.sql`AND ("deviceHint" LIKE '%Desktop%' OR "deviceHint" IS NULL)`;
  }
  return Prisma.empty;
}

function sqlAppClause(app: AppFilter): Prisma.Sql {
  if (app === 'all') return Prisma.empty;
  return Prisma.sql`AND app = ${app}`;
}

/** SiteVisit.visitedAt is UTC wall time in TIMESTAMP WITHOUT TIME ZONE (Prisma default). */
const HKT_DAY_SQL = Prisma.sql`(("visitedAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Hong_Kong')`;

async function dailyTrendHkt(
  rangeStart: Date,
  rangeDays: VisitorsRangeDays,
  app: AppFilter,
  device: DeviceFilter,
) {
  const rows = await prisma.$queryRaw<{ day: string; views: bigint; unique_visitors: bigint }[]>`
    SELECT
      to_char(${HKT_DAY_SQL}, 'YYYY-MM-DD') AS day,
      COUNT(*)::bigint AS views,
      COUNT(DISTINCT "ipHash")::bigint AS unique_visitors
    FROM "SiteVisit"
    WHERE "visitedAt" >= ${rangeStart}
      AND "isBot" = false
      AND "botKind" IS NULL
      ${sqlExcludeNonHumanAutomationUserAgents()}
      ${sqlAppClause(app)}
      ${sqlDeviceClause(device)}
    GROUP BY day
    ORDER BY day
  `;

  const byDay = new Map(
    rows.map((r) => [r.day, { views: Number(r.views), uniqueVisitors: Number(r.unique_visitors) }]),
  );
  return dayKeysForRange(rangeDays).map((date) => {
    const bucket = byDay.get(date);
    return { date, views: bucket?.views ?? 0, uniqueVisitors: bucket?.uniqueVisitors ?? 0 };
  });
}

async function landingPages(
  rangeStart: Date,
  app: AppFilter,
  device: DeviceFilter,
): Promise<RankRow[]> {
  const sessionRows = await prisma.$queryRaw<{ path: string; count: bigint }[]>`
    SELECT path, COUNT(*)::bigint AS count
    FROM (
      SELECT DISTINCT ON ("visitSessionId") path
      FROM "SiteVisit"
      WHERE "visitedAt" >= ${rangeStart}
        AND "continuesVisit" = false
        AND "visitSessionId" IS NOT NULL
        AND "isBot" = false
        AND "botKind" IS NULL
        ${sqlExcludeNonHumanAutomationUserAgents()}
        ${sqlAppClause(app)}
        ${sqlDeviceClause(device)}
      ORDER BY "visitSessionId", "visitedAt" ASC
    ) AS first_landings
    GROUP BY path
  `;

  const noSessionRows = await prisma.siteVisit.groupBy({
    by: ['path'],
    where: mergeWhere(buildVisitWhere(rangeStart, app), HUMAN_WHERE, deviceWhere(device), {
      continuesVisit: false,
      visitSessionId: null,
    }),
    _count: { _all: true },
  });

  const merged = new Map<string, number>();
  for (const row of sessionRows) {
    merged.set(row.path, (merged.get(row.path) || 0) + Number(row.count));
  }
  for (const row of noSessionRows) {
    merged.set(row.path, (merged.get(row.path) || 0) + row._count._all);
  }

  return Array.from(merged.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([label, count]) => ({ label, count }));
}

export async function queryVisitorAnalytics(
  rangeStart: Date,
  rangeDays: VisitorsRangeDays,
  app: AppFilter,
  device: DeviceFilter,
) {
  const humanWhere = humanRangeWhere(rangeStart, app, device);
  const allWhere = rangeWhere(rangeStart, app, device);

  const [
    views,
    uniqueRows,
    aiCrawlerRequests,
    scraperRequests,
    previousHashes,
    dailyTrend,
    topPagesList,
    landingPagesList,
    topReferrersList,
    channels,
  ] = await Promise.all([
    prisma.siteVisit.count({ where: humanWhere }),
    prisma.siteVisit.groupBy({
      by: ['ipHash'],
      where: { ...humanWhere, ipHash: { not: null } },
    }),
    prisma.siteVisit.count({ where: { ...allWhere, botKind: 'ai_crawler' } }),
    prisma.siteVisit.count({
      where: {
        ...allWhere,
        OR: [{ botKind: 'scraper' }, { isBot: true, botKind: null }],
      },
    }),
    prisma.siteVisit.findMany({
      where: {
        visitedAt: { lt: rangeStart },
        ...humanVisitorMonitorWhere(),
        ipHash: { not: null },
      },
      distinct: ['ipHash'],
      select: { ipHash: true },
    }),
    dailyTrendHkt(rangeStart, rangeDays, app, device),
    topPages(humanWhere),
    landingPages(rangeStart, app, device),
    topReferrers(humanWhere),
    channelBreakdown(humanWhere),
  ]);

  const uniqueHashes = uniqueRows.map((r) => r.ipHash).filter((h): h is string => Boolean(h));
  const previousVisitors = new Set(
    previousHashes.map((r) => r.ipHash).filter((h): h is string => Boolean(h)),
  );

  let newVisitors = 0;
  let returningVisitors = 0;
  for (const hash of uniqueHashes) {
    if (previousVisitors.has(hash)) returningVisitors += 1;
    else newVisitors += 1;
  }

  return {
    rangeStart: rangeStart.toISOString(),
    totals: {
      views,
      uniqueVisitors: uniqueHashes.length,
      aiCrawlerRequests,
      scraperRequests,
      newVisitors,
      returningVisitors,
    },
    dailyTrend,
    topPages: topPagesList,
    landingPages: landingPagesList,
    topReferrers: topReferrersList,
    channels,
  };
}