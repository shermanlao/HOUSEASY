/**
 * In-process context for a single listing sync run.
 * Optional {@link SYNC_MAX_DURATION_MS} aborts via signal; callers must cooperatively
 * stop between steps — the sync lock stays held until the run promise settles.
 */

let activeRun: AbortController | null = null;

export function startSyncRunContext(): AbortController {
  activeRun = new AbortController();
  return activeRun;
}

export function clearSyncRunContext(): void {
  activeRun = null;
}

export function getActiveSyncAbortSignal(): AbortSignal | undefined {
  return activeRun?.signal;
}

export function assertSyncNotAborted(): void {
  const signal = getActiveSyncAbortSignal();
  if (signal?.aborted) {
    const reason = signal.reason;
    throw reason instanceof Error
      ? reason
      : new Error(typeof reason === "string" ? reason : "Sync aborted");
  }
}