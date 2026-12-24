/** Shared lease form parsing (server + tests). */

export function parseRentDueDay(val: string | null): number | null {
  if (val == null || String(val).trim() === '') return null;
  const n = parseInt(String(val), 10);
  if (isNaN(n) || n < 1) return null;
  if (n > 31) return 31;
  return n;
}

export function parseStampDutyStatus(val: string | null): string | null {
  if (val == null || String(val).trim() === '') return null;
  if (val === 'stamped') return 'stamped';
  if (val === 'not_started') return 'not_started';
  return null;
}

export function parseCr109Status(val: string | null): string | null {
  if (val == null || String(val).trim() === '') return null;
  if (val === 'submitted') return 'submitted';
  if (val === 'not_started') return 'not_started';
  return null;
}