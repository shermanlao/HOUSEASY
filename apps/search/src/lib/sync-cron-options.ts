import type { TaskOptions } from "node-cron";
import { getSyncCronTimezone } from "@/lib/sync-policy";

/** node-cron 4.x default; too small for a busy Next.js server at hourly :00. */
export const NODE_CRON_DEFAULT_MISSED_TOLERANCE_MS = 1000;

/**
 * How late the event loop may be (ms) after a cron slot and still run that slot.
 * Production saw ~5–20s delays at the top of each hour with the 1s default.
 */
export const DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS = 120_000;

export function getSyncCronMissedExecutionToleranceMs(): number {
  const raw = process.env.SYNC_CRON_MISSED_TOLERANCE_MS?.trim();
  if (!raw) return DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) {
    return DEFAULT_SYNC_CRON_MISSED_TOLERANCE_MS;
  }
  return parsed;
}

/** Options passed to node-cron when registering the hourly incremental sync. */
export function getSyncCronTaskOptions(timezone = getSyncCronTimezone()): TaskOptions {
  return {
    timezone,
    missedExecutionTolerance: getSyncCronMissedExecutionToleranceMs(),
  };
}