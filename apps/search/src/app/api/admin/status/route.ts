import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isSearchAdminAuthorized } from "@/lib/admin-token";
import { isSyncInProgress } from "@/lib/sync-runner";

export async function GET(request: Request) {
  if (!process.env.SEARCH_ADMIN_TOKEN?.trim()) {
    return NextResponse.json(
      { success: false, error: "SEARCH_ADMIN_TOKEN is not configured" },
      { status: 503 }
    );
  }
  if (!isSearchAdminAuthorized(request)) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const [
    sale,
    rent,
    h28,
    squarefoot,
    transactions,
    stocks,
    sources,
    logs,
  ] = await Promise.all([
    prisma.propertyListing.count({ where: { type: "sale" } }),
    prisma.propertyListing.count({ where: { type: "rent" } }),
    prisma.propertyListing.count({ where: { sourceId: "28hse" } }),
    prisma.propertyListing.count({ where: { sourceId: "squarefoot" } }),
    prisma.marketTransaction.count(),
    prisma.estateStock.count(),
    prisma.dataSource.findMany({
      select: { id: true, nameZh: true, lastSyncAt: true },
      orderBy: { id: "asc" },
    }),
    prisma.syncLog.findMany({
      orderBy: { startedAt: "desc" },
      take: 10,
      select: {
        id: true,
        sourceId: true,
        status: true,
        message: true,
        itemCount: true,
        startedAt: true,
        endedAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    success: true,
    syncing: isSyncInProgress(),
    counts: {
      sale,
      rent,
      h28,
      squarefoot,
      transactions,
      stocks,
    },
    sources: sources.map((s) => ({
      id: s.id,
      nameZh: s.nameZh,
      lastSyncAt: s.lastSyncAt?.toISOString() ?? null,
    })),
    logs: logs.map((l) => ({
      id: l.id,
      sourceId: l.sourceId,
      status: l.status,
      message: l.message,
      itemCount: l.itemCount,
      startedAt: l.startedAt.toISOString(),
      endedAt: l.endedAt?.toISOString() ?? null,
    })),
  });
}
