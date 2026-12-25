import cron from "node-cron";
import { getSyncCronTaskOptions } from "@/lib/sync-cron-options";
import { getSyncCronExpression, getSyncCronTimezone } from "@/lib/sync-policy";
import {
  runAllSyncs,
  runAllSyncsIfStale,
  type SyncResult,
} from "./sync-runner";

const globalForScheduler = globalThis as typeof globalThis & {
  syncSchedulerStarted?: boolean;
  devSyncStarted?: boolean;
};

function logSyncResult(label: string, result: SyncResult) {
  if (result.skipped) {
    console.log(`[sync-scheduler] ${label}: skipped — ${result.cacheReason}`);
    return;
  }
  console.log(
    `[sync-scheduler] ${label}: stored in database — ` +
      `28Hse=${result.h28}, Squarefoot=${result.squarefoot}, ` +
      `transactions=${result.centanet.transactions}, stocks=${result.centanet.stocks}`
  );
}

/**
 * On `npm run dev`, refresh external sources only if local DB cache is stale/empty.
 * Pages always read from SQLite — no per-request scraping.
 */
export function startDevSync() {
  if (process.env.NODE_ENV !== "development") return;
  if (process.env.SYNC_ON_DEV_START === "false") {
    console.log("[sync-scheduler] Dev startup sync disabled via SYNC_ON_DEV_START=false");
    return;
  }
  if (globalForScheduler.devSyncStarted) return;
  globalForScheduler.devSyncStarted = true;

  console.log("[sync-scheduler] Dev startup: checking local database cache...");
  void runAllSyncsIfStale()
    .then((result) => logSyncResult("Dev startup", result))
    .catch((error) => {
      console.error(
        "[sync-scheduler] Dev startup sync failed:",
        error instanceof Error ? error.message : error
      );
    });
}

export function startSyncScheduler() {
  if (globalForScheduler.syncSchedulerStarted) return;
  globalForScheduler.syncSchedulerStarted = true;

  const enabled = process.env.SYNC_SCHEDULER_ENABLED !== "false";
  if (!enabled) {
    console.log("[sync-scheduler] Disabled via SYNC_SCHEDULER_ENABLED=false");
    return;
  }

  const cronExpr = getSyncCronExpression();
  const timezone = getSyncCronTimezone();
  cron.schedule(
    cronExpr,
    async () => {
      console.log("[sync-scheduler] Scheduled incremental sync: checking cache...");
      try {
        const result = await runAllSyncsIfStale();
        logSyncResult("Scheduled sync", result);
      } catch (error) {
        console.error(
          "[sync-scheduler] Sync failed:",
          error instanceof Error ? error.message : error
        );
      }
    },
    getSyncCronTaskOptions(timezone)
  );

  console.log(
    `[sync-scheduler] Scheduled background sync (${cronExpr}, ${timezone}); ` +
      `incremental when stale; app reads from local database`
  );
}
