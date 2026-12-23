import { parsePriceToHkd } from "@/lib/normalize";

export function isNegotiablePriceDisplay(priceDisplay: string | null | undefined): boolean {
  if (!priceDisplay) return true;
  return /面議|議價|待定|洽詢/.test(priceDisplay);
}

function normalizePriceDisplayForChecks(priceDisplay: string): string {
  return priceDisplay.replace(/\s+/g, " ").replace(/,/g, "").trim();
}

/** Obvious placeholder amounts — comma thousands must not break detection. */
export function isPlaceholderPriceDisplay(
  priceDisplay: string | null | undefined,
  listingType?: string
): boolean {
  if (!priceDisplay?.trim()) return true;
  const d = normalizePriceDisplayForChecks(priceDisplay);
  if (/面議|議價/.test(d)) return true;

  if (listingType === "sale" || !listingType) {
    if (/售\$?[12](?:萬|億)?$/.test(d)) return true;
    if (/^售\$?([12])(?!\d)/.test(d) && !/萬|億/.test(d)) return true;
  }
  return false;
}

/** Sale row priced like rent copy (e.g. only「租$60000」or「可收租$14K」without a sale figure). */
export function salePriceLooksLikeRent(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): boolean {
  if (type !== "sale" || !priceDisplay) return false;
  const d = normalizePriceDisplayForChecks(priceDisplay);
  const hasSaleFigure = /售\s*\$[\d.]+(?:萬|億)/.test(d);
  if (hasSaleFigure) return false;
  if (/^租\s*\$/.test(d) || /可收租\$/.test(d)) return true;
  const parsedSale = parsePriceToHkd(priceDisplay, "sale");
  if (parsedSale == null && price != null && price > 0 && price < 100_000) {
    return true;
  }
  return false;
}

export function isWeakOrPlaceholderPrice(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): boolean {
  if (price == null || price === 0) return true;
  if (isNegotiablePriceDisplay(priceDisplay)) return true;
  if (isPlaceholderPriceDisplay(priceDisplay, type)) return true;
  if (salePriceLooksLikeRent(type, price, priceDisplay)) return true;
  if (type === "sale" && price < 50_000) return true;
  if (type === "rent" && price > 0 && price < 1000) return true;
  return false;
}

/** PSF sort/filter/display: use full weak rules when priceDisplay exists; else numeric guards only. */
export function isWeakPriceForPsf(
  type: string,
  price: number | null | undefined,
  priceDisplay: string | null | undefined
): boolean {
  if (price == null || price === 0) return true;
  if (priceDisplay?.trim()) {
    return isWeakOrPlaceholderPrice(type, price, priceDisplay);
  }
  if (type === "sale" && price < 50_000) return true;
  if (type === "rent" && price > 0 && price < 1000) return true;
  return false;
}

/**
 * Conservative repair: never clears a plausible stored sale price unless the display is a true placeholder.
 */
export function isParkingOnlyRentDisplay(
  priceDisplay: string | null | undefined
): boolean {
  if (!priceDisplay?.trim()) return false;
  if (!/車位/.test(priceDisplay)) return false;
  const withoutParking = priceDisplay.replace(/車位[^|；。]*/g, "");
  return !/租\s*\$/.test(withoutParking);
}

export function repairPriceFromDisplay(
  type: string,
  price: number | null,
  priceDisplay: string | null | undefined,
  title?: string | null
): number | null {
  if (!priceDisplay?.trim()) return price;

  const parkingRentCopy =
    type === "rent" &&
    (/車位\s*月租/.test(`${title ?? ""} ${priceDisplay}`) ||
      isParkingOnlyRentDisplay(priceDisplay) ||
      isParkingOnlyRentDisplay(title));

  if (parkingRentCopy && price != null && price < 1000) {
    return price;
  }

  const reparsed = parsePriceToHkd(priceDisplay, type as "sale" | "rent", title);

  if (type === "sale" && price != null && price >= 50_000) {
    if (isPlaceholderPriceDisplay(priceDisplay, type)) return null;
    if (reparsed != null && reparsed >= 50_000) return reparsed;
    return price;
  }

  if (isPlaceholderPriceDisplay(priceDisplay, type) || isNegotiablePriceDisplay(priceDisplay)) {
    if (type === "sale" && price != null && price >= 50_000) return price;
    return null;
  }

  if (type === "sale" && salePriceLooksLikeRent(type, price, priceDisplay)) {
    if (reparsed != null && reparsed >= 100_000) return reparsed;
    return null;
  }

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
    if (parkingRentCopy) return price;
    return reparsed;
  }

  return price;
}