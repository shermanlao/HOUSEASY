import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import {
  buildVisitWhere,
  displaySourceForRow,
  typeLabelForRow,
  type AppFilter,
  type DeviceFilter,
  type SiteVisitRow,
  type VisitorsRangeDays,
} from '@/lib/visitor-analytics';
import { queryVisitorAnalytics } from '@/lib/visitor-analytics-query';
import { deviceHintMatchesFilter } from '@/lib/visitor-log';
import { hktRangeStartUtc } from '@/lib/visitor-log';

const visitSelect = {
  id: true,
  visitedAt: true,
  app: true,
  path: true,
  referrer: true,
  deviceHint: true,
  userAgent: true,
  isBot: true,
  botKind: true,
  utmSource: true,
  utmMedium: true,
  utmCampaign: true,
  visitSessionId: true,
  entryChannel: true,
  entrySourceLabel: true,
  continuesVisit: true,
  ipHash: true,
} as const;

function parseRangeDays(raw: string | null): VisitorsRangeDays {
  if (raw === '7') return 7;
  if (raw === '30') return 30;
  return 1;
}

function parseAppFilter(raw: string | null): AppFilter {
  if (raw === 'search' || raw === 'rental') return raw;
  return 'all';
}

function parseDeviceFilter(raw: string | null): DeviceFilter {
  if (raw === 'mobile' || raw === 'desktop') return raw;
  return 'all';
}

export async function GET(request: Request) {
  try {
    await requireAdmin();
  } catch (err: unknown) {
    if (err instanceof Error) {
      if (err.message === 'UNAUTHORIZED') {
        return NextResponse.json({ error: '請先登入' }, { status: 401 });
      }
      if (err.message === 'FORBIDDEN') {
        return NextResponse.json({ error: '權限不足' }, { status: 403 });
      }
    }
    return NextResponse.json({ error: '讀取失敗' }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const rangeDays = parseRangeDays(searchParams.get('range'));
  const app = parseAppFilter(searchParams.get('app'));
  const device = parseDeviceFilter(searchParams.get('device'));
  const limitRaw = Number(searchParams.get('limit') || '80');
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 80, 1), 200);

  const rangeStart = hktRangeStartUtc(rangeDays);
  const where = buildVisitWhere(rangeStart, app);

  const [analytics, recent] = await Promise.all([
    queryVisitorAnalytics(rangeStart, rangeDays, app, device),
    prisma.siteVisit.findMany({
      where,
      orderBy: { visitedAt: 'desc' },
      take: Math.min(limit * 4, 400),
      select: visitSelect,
    }),
  ]);

  return NextResponse.json({
    filters: { rangeDays, app, device },
    ...analytics,
    visits: recent
      .map((v) => v as SiteVisitRow)
      .filter((row) => device === 'all' || deviceHintMatchesFilter(row.deviceHint, device))
      .slice(0, limit)
      .map((row) => {
        const source = displaySourceForRow(row);
        return {
          id: row.id,
          visitedAt: row.visitedAt.toISOString(),
          app: row.app,
          path: row.path,
          deviceHint: row.deviceHint,
          typeLabel: typeLabelForRow(row),
          channelLabel: source.channelLabel,
          sourceLabel: source.sourceLabel,
          sourceTitle: source.sourceTitle,
        };
      }),
  });
}