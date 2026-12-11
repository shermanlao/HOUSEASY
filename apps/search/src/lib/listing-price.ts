import { parsePriceToHkd } from "@/lib/normalize";

export function isNegotiablePriceDisplay(priceDisplay: string | null | undefined): boolean {
  if (!priceDisplay) return true;
  return /面議|議價|待定|洽詢/.test(priceDisplay);
}

/** Obvious placeholder amounts in marketing copy — never treat as HKD. */
export function isPlaceholderPriceDisplay(
  priceDisplay: string | null | undefined,
  listingType?: string
): boolean {
  if (!priceDisplay?.trim()) return true;
  const d = priceDisplay.replace(/\s+/g, " ");
  if (/售\s*\$?\s*[12](?!\d)(?!\s*萬)(?!\s*億)/.test(d)) return true;
  if (/售\s*\$?\s*1\s*萬(?!\s*元)/.test(d) && !/億/.test(d)) {
    return true;
  }
  if (listingType === "sale" && /^售\s*\$?\s*\d{1,2}(?:\.\d+)?(?!\s*(?:萬|億|元))/.test(d)) {
    const m = d.match(/^售\s*\$?\s*(\d+(?:\.\d+)?)/);
    if (m && parseFloat(m[1]) <= 10) return true;
  }
  return false;
}

export function isWeakOrPlaceholderPrice(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): boolean {
  if (price == null) return true;
  if (isNegotiablePriceDisplay(priceDisplay)) return true;
  if (isPlaceholderPriceDisplay(priceDisplay, type)) return true;
  if (type === "sale" && price < 50_000) return true;
  if (type === "rent" && price > 0 && price < 1000) return true;
  return false;
}

/**
 * Conservative repair: only when display text clearly states the amount.
 * Returns null to clear junk stored numbers (sorts last after backfill).
 */
export function repairPriceFromDisplay(
  type: string,
  price: number | null,
  priceDisplay: string | null | undefined
): number | null {
  if (!priceDisplay?.trim()) return price;

  if (isPlaceholderPriceDisplay(priceDisplay, type) || isNegotiablePriceDisplay(priceDisplay)) {
    return null;
  }

  const reparsed = parsePriceToHkd(priceDisplay, type as "sale" | "rent");
  if (reparsed == null) {
    if (isWeakOrPlaceholderPrice(type, price, priceDisplay)) return null;
    return price;
  }

  if (price == null) return reparsed;

  if (isWeakOrPlaceholderPrice(type, price, priceDisplay)) {
    return reparsed;
  }

  if (type === "sale" && price < 50_000 && reparsed >= 100_000) {
    return reparsed;
  }

  if (type === "rent" && price < 1000 && reparsed >= 1000) {
    return reparsed;
  }

  return price;
}