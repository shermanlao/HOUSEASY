/**
 * Reject when `promise` does not settle within `timeoutMs`.
 * Used for OCR and long sync steps that may hang without rejecting (e.g. missing worker script).
 */
export async function promiseWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  if (timeoutMs <= 0) return promise;

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export function getEnvTimeoutMs(
  envKey: string,
  fallbackMs: number
): number {
  const raw = process.env[envKey]?.trim();
  if (!raw) return fallbackMs;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed < 0) return fallbackMs;
  return parsed;
}