import { prisma } from "@/lib/db";

const DEFAULT_MIN_INTERVAL_MINUTES = 60; // hourly incremental default
const DEFAULT_CRON = "0 * * * *"; // every hour at :00
const DEFAULT_CRON_TIMEZONE = "Asia/Hong_Kong";

export interface SyncStatus {
  listingCount: number;
  lastSyncAt: Date | null;
  minIntervalMinutes: number;
  isStale: boolean;
  reason: string;
}

function getMinIntervalMinutes(): number {
  const raw = process.env.SYNC_MIN_INTERVAL_MINUTES;
  if (!raw) return DEFAULT_MIN_INTERVAL_MINUTES;
  const parsed = parseInt(raw, 10);
  return Number.isNaN(parsed) || parsed < 0 ? DEFAULT_MIN_INTERVAL_MINUTES : parsed;
}

export function getSyncCronExpression(): string {
  return process.env.SYNC_CRON?.trim() || DEFAULT_CRON;
}

/** IANA timezone for node-cron scheduled sync (VPS should use Asia/Hong_Kong). */
export function getSyncCronTimezone(): string {
  return process.env.SYNC_CRON_TIMEZONE?.trim() || DEFAULT_CRON_TIMEZONE;
}

/** Latest sync time across all configured data sources. */
export async function getLastSyncAt(): Promise<Date | null> {
  const sources = await prisma.dataSource.findMany({
    select: { lastSyncAt: true },
  });
  const times = sources
    .map((s) => s.lastSyncAt)
    .filter((t): t is Date => t != null);
  if (!times.length) return null;
  return new Date(Math.max(...times.map((t) => t.getTime())));
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const [listingCount, lastSyncAt] = await Promise.all([
    prisma.propertyListing.count(),
    getLastSyncAt(),
  ]);

  const minIntervalMinutes = getMinIntervalMinutes();
  const force = process.env.SYNC_FORCE_ON_DEV_START === "true";

  if (force) {
    return {
      listingCount,
      lastSyncAt,
      minIntervalMinutes,
      isStale: true,
      reason: "SYNC_FORCE_ON_DEV_START=true",
    };
  }

  if (listingCount === 0) {
    return {
      listingCount,
      lastSyncAt,
      minIntervalMinutes,
      isStale: true,
      reason: "database has no listings",
    };
  }

  if (!lastSyncAt) {
    return {
      listingCount,
      lastSyncAt,
      minIntervalMinutes,
      isStale: true,
      reason: "no prior sync recorded",
    };
  }

  const ageMs = Date.now() - lastSyncAt.getTime();
  const minIntervalMs = minIntervalMinutes * 60 * 1000;
  const isStale = ageMs >= minIntervalMs;

  return {
    listingCount,
    lastSyncAt,
    minIntervalMinutes,
    isStale,
    reason: isStale
      ? `last sync ${Math.round(ageMs / 60000)} min ago (threshold ${minIntervalMinutes} min)`
      : `fresh — last sync ${Math.round(ageMs / 60000)} min ago`,
  };
}

/** Whether an external fetch is needed, or local DB cache is still valid. */
export async function isSyncNeeded(): Promise<boolean> {
  const status = await getSyncStatus();
  return status.isStale;
}
