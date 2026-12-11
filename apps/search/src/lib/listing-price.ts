import { parsePriceToHkd } from "@/lib/normalize";

export function isNegotiablePriceDisplay(priceDisplay: string | null | undefined): boolean {
  if (!priceDisplay) return true;
  return /面議|議價|待定|洽詢/.test(priceDisplay);
}

/** Placeholder or junk prices that should sort last and may be repaired from display text. */
export function isWeakOrPlaceholderPrice(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): boolean {
  if (price == null) return true;
  if (isNegotiablePriceDisplay(priceDisplay)) return true;
  const display = priceDisplay ?? "";
  if (/\$\s*1(?!\d)/.test(display)) return true;
  if (type === "sale" && price < 50_000 && !/元/.test(display)) return true;
  if (type === "rent" && price > 0 && price < 1000 && !/[Kk千萬]/.test(display)) {
    return true;
  }
  return false;
}

export function repairPriceFromDisplay(
  type: string,
  price: number | null,
  priceDisplay: string | null | undefined
): number | null {
  if (!priceDisplay?.trim()) return price;
  const reparsed = parsePriceToHkd(priceDisplay, type as "sale" | "rent");
  if (reparsed == null) return price;
  if (price == null) return reparsed;
  if (isWeakOrPlaceholderPrice(type, price, priceDisplay)) return reparsed;
  if (type === "sale" && price < 50_000 && reparsed >= 100_000) return reparsed;
  if (type === "rent" && price < 1000 && reparsed >= 1000) return reparsed;
  return price;
}

export function listingTypeFromPriceDisplay(
  priceDisplay: string | null | undefined
): "sale" | "rent" | undefined {
  if (!priceDisplay) return undefined;
  if (/^租|租\s*\$/.test(priceDisplay.trim())) return "rent";
  if (/^售|售\s*\$/.test(priceDisplay.trim())) return "sale";
  return undefined;
}