import { formatPrice } from "@/lib/constants";
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";

export const MISSING_PRICE_LABEL = "價格未提供";

export function formatListingPrice(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): string {
  if (isWeakOrPlaceholderPrice(type, price ?? null, priceDisplay)) {
    if (priceDisplay?.trim() && !/^售\s*\$0|^租\s*\$0/.test(priceDisplay.replace(/\s+/g, ""))) {
      if (/面議|議價|待定|洽詢/.test(priceDisplay)) return priceDisplay.trim();
    }
    return MISSING_PRICE_LABEL;
  }
  if (priceDisplay?.trim()) return priceDisplay.trim();
  return formatPrice(price);
}