function timestamp(): string {
  return new Date().toLocaleTimeString("zh-HK", { hour12: false });
}

export function formatElapsed(ms: number): string {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `${min}m ${rem}s` : `${min}m`;
}

export function formatProgress(current: number, total: number): string {
  if (total <= 0) return `${current}`;
  const pct = Math.round((current / total) * 100);
  return `${current}/${total} (${pct}%)`;
}

export function formatEta(elapsedMs: number, current: number, total: number): string {
  if (current <= 0 || total <= current) return "";
  const remaining = total - current;
  const msPerItem = elapsedMs / current;
  return `, ETA ~${formatElapsed(Math.round(remaining * msPerItem))}`;
}

export function logSync(source: string, message: string): void {
  console.log(`[sync ${timestamp()}] [${source}] ${message}`);
}

export function logSyncEvery(
  source: string,
  current: number,
  total: number,
  message: string,
  every = 25,
  startedAtMs?: number
): void {
  if (current === 1 || current === total || current % every === 0) {
    const eta =
      startedAtMs !== undefined
        ? formatEta(Date.now() - startedAtMs, current, total)
        : "";
    logSync(source, `${formatProgress(current, total)}${eta} — ${message}`);
  }
}

export function getSyncProgressEvery(envKey: string, fallback = 25): number {
  const raw = process.env[envKey];
  if (!raw) return fallback;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 1) return fallback;
  return parsed;
}

/** Log once if a single slow step (e.g. detail fetch) exceeds threshold. */
export async function withSlowStepHeartbeat<T>(
  source: string,
  label: string,
  fn: () => Promise<T>,
  thresholdMs = 20000
): Promise<T> {
  let done = false;
  const timer = setTimeout(() => {
    if (!done) logSync(source, `${label} — still in progress…`);
  }, thresholdMs);
  try {
    return await fn();
  } finally {
    done = true;
    clearTimeout(timer);
  }
}
