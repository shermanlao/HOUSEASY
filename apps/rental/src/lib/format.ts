/** Round a number to 2 decimal places for currency/decimal display. Fixes float imprecision. */
export function roundCurrency(n: number): number {
  if (typeof n !== 'number' || Number.isNaN(n)) return 0;
  return Math.round(n * 100) / 100;
}
