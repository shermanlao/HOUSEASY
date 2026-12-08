/** Full crawl vs hourly incremental (new listings + light list-card updates). */
export type SyncFetchMode = "full" | "incremental";

export function isIncrementalSyncMode(mode: SyncFetchMode): boolean {
  return mode === "incremental";
}