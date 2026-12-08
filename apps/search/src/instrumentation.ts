export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startDevSync, startSyncScheduler } = await import("./lib/sync-scheduler");
    startDevSync();
    startSyncScheduler();
  }
}
