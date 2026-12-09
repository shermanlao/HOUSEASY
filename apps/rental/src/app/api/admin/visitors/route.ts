import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { hktDayStartUtc } from '@/lib/visitor-log';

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
  const limitRaw = Number(searchParams.get('limit') || '80');
  const limit = Math.min(Math.max(Number.isFinite(limitRaw) ? limitRaw : 80, 1), 200);

  const dayStart = hktDayStartUtc();

  const [visitsToday, uniqueVisitorsToday, botsToday, recent] = await Promise.all([
    prisma.siteVisit.count({
      where: { visitedAt: { gte: dayStart }, isBot: false },
    }),
    prisma.siteVisit.findMany({
      where: { visitedAt: { gte: dayStart }, isBot: false, ipHash: { not: null } },
      distinct: ['ipHash'],
      select: { ipHash: true },
    }),
    prisma.siteVisit.count({
      where: { visitedAt: { gte: dayStart }, isBot: true },
    }),
    prisma.siteVisit.findMany({
      orderBy: { visitedAt: 'desc' },
      take: limit,
      select: {
        id: true,
        visitedAt: true,
        app: true,
        path: true,
        referrer: true,
        deviceHint: true,
        isBot: true,
      },
    }),
  ]);

  return NextResponse.json({
    dayStartHkt: dayStart.toISOString(),
    totals: {
      visitsToday,
      uniqueVisitorsToday: uniqueVisitorsToday.length,
      botsToday,
    },
    visits: recent.map((v) => ({
      ...v,
      visitedAt: v.visitedAt.toISOString(),
    })),
  });
}