import { isWeakOrPlaceholderPrice, isWeakPriceForPsf } from "@/lib/listing-price";

export interface ListingPsfInput {
  type: string;
  price: number | null;
  priceDisplay?: string | null;
  saleableArea?: number | null;
  grossArea?: number | null;
  pricePerSaleableSqft?: number | null;
  pricePerGrossSqft?: number | null;
}

/** Saleable larger than gross — do not treat both as authoritative. */
export function hasContradictoryAreas(
  saleableArea?: number | null,
  grossArea?: number | null
): boolean {
  if (saleableArea == null || grossArea == null) return false;
  if (saleableArea <= 0 || grossArea <= 0) return false;
  return saleableArea > grossArea;
}

export function trustedSaleableArea(input: ListingPsfInput): number | null {
  const saleable = input.saleableArea ?? null;
  const gross = input.grossArea ?? null;
  if (saleable == null || saleable <= 0) return null;
  if (hasContradictoryAreas(saleable, gross)) return null;
  return saleable;
}

export function trustedGrossArea(input: ListingPsfInput): number | null {
  const saleable = input.saleableArea ?? null;
  const gross = input.grossArea ?? null;
  if (gross == null || gross <= 0) return null;
  if (hasContradictoryAreas(saleable, gross)) return null;
  return gross;
}

function roundPsf(value: number): number {
  return Math.round(value);
}

function psfFromPriceAndArea(
  price: number | null,
  area: number | null
): number | null {
  if (price == null || price <= 0 || area == null || area <= 0) return null;
  return roundPsf(price / area);
}

function storedPsfMatchesPrice(
  stored: number | null | undefined,
  price: number | null,
  area: number | null
): boolean {
  if (stored == null || stored <= 0 || price == null || price <= 0 || !area) {
    return false;
  }
  const computed = price / area;
  if (computed <= 0) return false;
  const relDiff = Math.abs(stored - computed) / computed;
  return relDiff <= 0.05;
}

/** Prefer price÷trusted area; fall back to stored when it matches that division. */
export function resolvePricePerSaleableSqft(
  input: ListingPsfInput
): number | null {
  if (isWeakPriceForPsf(input.type, input.price ?? null, input.priceDisplay ?? null)) {
    return null;
  }
  if (hasContradictoryAreas(input.saleableArea, input.grossArea)) return null;
  const area = trustedSaleableArea(input);
  const fromPrice = psfFromPriceAndArea(input.price, area);
  if (fromPrice != null) return fromPrice;
  if (
    storedPsfMatchesPrice(
      input.pricePerSaleableSqft,
      input.price,
      input.saleableArea ?? null
    )
  ) {
    return input.pricePerSaleableSqft ?? null;
  }
  return null;
}

export function resolvePricePerGrossSqft(input: ListingPsfInput): number | null {
  if (isWeakPriceForPsf(input.type, input.price ?? null, input.priceDisplay ?? null)) {
    return null;
  }
  if (hasContradictoryAreas(input.saleableArea, input.grossArea)) return null;
  const area = trustedGrossArea(input);
  const fromPrice = psfFromPriceAndArea(input.price, area);
  if (fromPrice != null) return fromPrice;
  if (
    storedPsfMatchesPrice(
      input.pricePerGrossSqft,
      input.price,
      input.grossArea ?? null
    )
  ) {
    return input.pricePerGrossSqft ?? null;
  }
  return null;
}

export function resolvePsfForAreaType(
  input: ListingPsfInput,
  areaType: "saleable" | "gross"
): number | null {
  return areaType === "gross"
    ? resolvePricePerGrossSqft(input)
    : resolvePricePerSaleableSqft(input);
}

export function reconcileStoredPsfFields<T extends ListingPsfInput>(listing: T): T {
  if (
    isWeakOrPlaceholderPrice(
      listing.type,
      listing.price,
      listing.priceDisplay ?? null
    )
  ) {
    return {
      ...listing,
      pricePerSaleableSqft: null,
      pricePerGrossSqft: null,
    };
  }
  return {
    ...listing,
    pricePerSaleableSqft: resolvePricePerSaleableSqft(listing),
    pricePerGrossSqft: resolvePricePerGrossSqft(listing),
  };
}