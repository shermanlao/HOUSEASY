import { roundCurrency } from '@/lib/format';

/** Print placeholders for tenancy agreement — blank fields show writable underlines. */

export const PRINT_UNDERLINE_HTML =
  '<span style="display:inline-block;min-width:10em;border-bottom:1px solid #333;vertical-align:bottom;">&nbsp;</span>';

export function printText(value: string | null | undefined): string {
  const t = value?.trim();
  return t ? escapeHtml(t) : PRINT_UNDERLINE_HTML;
}

export function printHKDate(d: Date | string | null | undefined): string {
  if (!d) return PRINT_UNDERLINE_HTML;
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return PRINT_UNDERLINE_HTML;
  const [y, m, day] = date.toISOString().split('T')[0].split('-');
  return `${parseInt(day, 10)}/${parseInt(m, 10)}/${y}`;
}

export function printYMDForFilename(d: Date | string | null | undefined): string {
  if (!d) return 'undated';
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return 'undated';
  return date.toISOString().split('T')[0];
}

export function printMoney(amount: number | null | undefined): string {
  if (amount == null || Number.isNaN(amount)) return PRINT_UNDERLINE_HTML;
  return `<strong>${roundCurrency(amount).toLocaleString()}</strong>`;
}

export function printRentDueDay(day: number | null | undefined): string {
  if (day == null) return PRINT_UNDERLINE_HTML;
  return String(day);
}

export function ordinalDayEn(day: number | null | undefined): string {
  if (day == null) return PRINT_UNDERLINE_HTML;
  const n = day;
  const v = n % 100;
  const suffix =
    v >= 11 && v <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}