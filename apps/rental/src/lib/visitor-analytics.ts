import type { Prisma } from '@prisma/client';
import {
  CONTINUED_VISIT_SOURCE_LABEL,
  LEGACY_ENTRY_AMBIGUOUS_LABEL,
  classifyChannel,
  isLegacyAmbiguousEntry,
  resolveEntrySource,
  resolveStoredEntryDisplay,
  normalizeVisitorChannel,
  type VisitorChannel,
} from '@/lib/visitor-source';
import { botKindLabel, effectiveBotKind } from '@/lib/visitor-bot';
import { deviceHintMatchesFilter, hktDayStartUtc, type DeviceFilterBucket } from '@/lib/visitor-log';

export type VisitorsRangeDays = 1 | 7 | 30;
export type AppFilter = 'all' | 'search' | 'rental';
export type DeviceFilter = 'all' | DeviceFilterBucket;

export type SiteVisitRow = {
  id: string;
  visitedAt: Date;
  app: string;
  path: string;
  referrer: string | null;
  deviceHint: string | null;
  isBot: boolean;
  botKind: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  visitSessionId: string | null;
  entryChannel: string | null;
  entrySourceLabel: string | null;
  continuesVisit: boolean;
  ipHash: string | null;
  userAgent: string | null;
};

function matchesApp(row: SiteVisitRow, app: AppFilter): boolean {
  if (app === 'all') return true;
  return row.app === app;
}

function matchesDevice(row: SiteVisitRow, device: DeviceFilter): boolean {
  if (device === 'all') return true;
  return deviceHintMatchesFilter(row.deviceHint, device);
}

function isHuman(row: SiteVisitRow): boolean {
  return effectiveBotKind(row.userAgent, row.botKind, row.isBot) === null;
}

export function buildVisitWhere(
  rangeStart: Date,
  app: AppFilter,
): Prisma.SiteVisitWhereInput {
  const where: Prisma.SiteVisitWhereInput = {
    visitedAt: { gte: rangeStart },
  };
  if (app !== 'all') {
    where.app = app;
  }
  return where;
}

export function displaySourceForRow(row: SiteVisitRow): {
  channel: VisitorChannel;
  channelLabel: string;
  sourceLabel: string;
  sourceTitle: string;
  /** Key for 渠道分佈 — usually the concrete source name. */
  distributionLabel: string;
} {
  if (row.continuesVisit) {
    const ambiguous = isLegacyAmbiguousEntry(row.entryChannel, row.entrySourceLabel);
    const entry = resolveStoredEntryDisplay(row.entryChannel, row.entrySourceLabel);
    const entrySourceText = ambiguous ? LEGACY_ENTRY_AMBIGUOUS_LABEL : entry.label;
    return {
      channel: entry.channel,
      channelLabel: ambiguous ? '舊記錄' : entry.channelLabel,
      sourceLabel: `${CONTINUED_VISIT_SOURCE_LABEL} · ${entrySourceText}`,
      sourceTitle: ambiguous
        ? `儲存時標記為：${row.entrySourceLabel || 'direct'}`
        : entry.label,
      distributionLabel: entry.label,
    };
  }

  const resolved = resolveEntrySource(row);
  return {
    channel: resolved.channel,
    channelLabel: resolved.channelLabel,
    sourceLabel: resolved.label,
    sourceTitle: resolved.label,
    distributionLabel: resolved.label,
  };
}

export function typeLabelForRow(row: SiteVisitRow): string {
  return botKindLabel(
    row.botKind as 'ai_crawler' | 'scraper' | null,
    row.isBot,
    row.userAgent,
  );
}

function hktDayKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Hong_Kong',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function aggregateVisitorAnalytics(
  rows: SiteVisitRow[],
  rangeDays: VisitorsRangeDays,
  app: AppFilter,
  device: DeviceFilter,
  rangeStart: Date,
  previousVisitors: Set<string>,
) {
  const filtered = rows.filter((r) => matchesApp(r, app) && matchesDevice(r, device));

  const humanRows = filtered.filter(isHuman);
  const views = humanRows.length;
  const uniqueHashes = new Set(humanRows.map((r) => r.ipHash).filter(Boolean) as string[]);

  let aiCrawler = 0;
  let scraper = 0;
  for (const r of filtered) {
    const kind = effectiveBotKind(r.userAgent, r.botKind, r.isBot);
    if (kind === 'ai_crawler') aiCrawler += 1;
    else if (kind === 'scraper') scraper += 1;
  }

  const dayKeys: string[] = [];
  const todayStart = hktDayStartUtc();
  for (let i = rangeDays - 1; i >= 0; i--) {
    dayKeys.push(hktDayKey(new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000)));
  }

  const trendMap = new Map<string, { views: number; unique: Set<string> }>();
  for (const key of dayKeys) {
    trendMap.set(key, { views: 0, unique: new Set() });
  }

  const pageCounts = new Map<string, number>();
  const referrerCounts = new Map<string, number>();
  const sourceBreakdownCounts = new Map<string, number>();
  const landingCounts = new Map<string, number>();
  const seenSessionLanding = new Set<string>();
  const seenSessionChannel = new Set<string>();

  let newVisitors = 0;
  let returningVisitors = 0;

  for (const hash of Array.from(uniqueHashes)) {
    if (previousVisitors.has(hash)) returningVisitors += 1;
    else newVisitors += 1;
  }

  for (const row of humanRows) {
    const dayKey = hktDayKey(row.visitedAt);
    const bucket = trendMap.get(dayKey);
    if (bucket) {
      bucket.views += 1;
      if (row.ipHash) bucket.unique.add(row.ipHash);
    }

    pageCounts.set(row.path, (pageCounts.get(row.path) || 0) + 1);

    if (!row.continuesVisit) {
      const display = displaySourceForRow(row);
      const sessionKey = row.visitSessionId;
      if (sessionKey) {
        if (!seenSessionChannel.has(sessionKey)) {
          seenSessionChannel.add(sessionKey);
          sourceBreakdownCounts.set(
            display.distributionLabel,
            (sourceBreakdownCounts.get(display.distributionLabel) || 0) + 1,
          );
        }
      } else {
        sourceBreakdownCounts.set(
          display.distributionLabel,
          (sourceBreakdownCounts.get(display.distributionLabel) || 0) + 1,
        );
      }

      if (row.visitSessionId) {
        if (!seenSessionLanding.has(row.visitSessionId)) {
          seenSessionLanding.add(row.visitSessionId);
          landingCounts.set(row.path, (landingCounts.get(row.path) || 0) + 1);
        }
      } else {
        landingCounts.set(row.path, (landingCounts.get(row.path) || 0) + 1);
      }

      if (
        display.channel !== 'no_source' &&
        display.channel !== 'internal' &&
        display.distributionLabel !== CONTINUED_VISIT_SOURCE_LABEL
      ) {
        referrerCounts.set(
          display.distributionLabel,
          (referrerCounts.get(display.distributionLabel) || 0) + 1,
        );
      }
    }
  }

  const dailyTrend = dayKeys.map((date) => {
    const bucket = trendMap.get(date)!;
    return { date, views: bucket.views, uniqueVisitors: bucket.unique.size };
  });

  function topFromMap(map: Map<string, number>, limit: number) {
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([label, count]) => ({ label, count }));
  }

  const channels = topFromMap(sourceBreakdownCounts, 25);

  return {
    rangeStart: rangeStart.toISOString(),
    totals: {
      views,
      uniqueVisitors: uniqueHashes.size,
      aiCrawlerRequests: aiCrawler,
      scraperRequests: scraper,
      newVisitors,
      returningVisitors,
    },
    dailyTrend,
    topPages: topFromMap(pageCounts, 10),
    landingPages: topFromMap(landingCounts, 10),
    topReferrers: topFromMap(referrerCounts, 10),
    channels,
  };
}

/** Fallback channel for legacy rows without entryChannel at ingest time. */
export function legacyChannel(row: SiteVisitRow): VisitorChannel {
  if (row.entryChannel) return normalizeVisitorChannel(row.entryChannel);
  return classifyChannel(row);
}