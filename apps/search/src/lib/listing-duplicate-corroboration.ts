import type { DuplicateListingSlice } from "@/lib/listing-duplicate-key";
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";

export type DuplicateCorroborationSlice = DuplicateListingSlice & {
  address?: string | null;
  title?: string | null;
  price?: number | null;
  priceDisplay?: string | null;
};

/** Agent placeholder refs — never use ref+area alone across units. */
export function isPlaceholderPropertyRefNo(ref: string): boolean {
  const t = ref.trim().toUpperCase();
  if (t === "123456" || t === "W123456") return true;
  if (/^W\d{5,7}$/.test(t)) return true;
  if (/^(\d)\1+$/.test(t) && t.length >= 4) return true;
  if (/^0\d{4,7}$/.test(t)) return true;
  return false;
}

export function isStrongCrossEstatePropertyRefNo(
  ref: string,
  estate: string
): boolean {
  if (isPlaceholderPropertyRefNo(ref)) return false;
  const t = ref.trim();
  if (/^M\d{6,}$/i.test(t)) return true;
  if (/^MUZ\d+/i.test(t)) return true;
  if (/^T\d{5,}$/i.test(t)) return true;
  if (t.length >= 9 && /^[A-Za-z0-9-]+$/.test(t) && /[A-Za-z]/.test(t)) {
    return true;
  }
  return false;
}

export function extractSaleableSqftFromTitle(
  title: string | null | undefined
): number | null {
  if (!title?.trim()) return null;
  const m =
    title.match(/實用[：:\s]*(\d{2,5})\s*呎/) ??
    title.match(/(\d{2,5})\s*呎\s*實用/) ??
    title.match(/實用面積[：:\s]*(\d{2,5})/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function listingTitleAreaConsistentWithStored(
  listing: DuplicateCorroborationSlice
): boolean {
  const fromTitle = extractSaleableSqftFromTitle(listing.title ?? null);
  const stored = listing.saleableArea ?? listing.grossArea;
  if (!fromTitle || !stored || stored <= 0) return true;
  const rel = Math.abs(fromTitle - stored) / stored;
  return rel <= 0.12;
}

export function addressStreetKey(
  address: string | null | undefined
): string | null {
  if (!address?.trim()) return null;
  let s = address.replace(/\s+/g, "").trim();
  s = s.replace(/\([^)]*\)/g, "");
  const m = s.match(/^(.+?\d+號?)/);
  const core = (m?.[1] ?? s).slice(0, 48);
  return core || null;
}

function grossAreasCorroborate(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  const ga = a.grossArea;
  const gb = b.grossArea;
  if (ga == null || gb == null || ga <= 0 || gb <= 0) return true;
  const rel = Math.abs(ga - gb) / Math.max(ga, gb);
  return rel <= 0.06;
}

function pricesCorroborate(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  const weakA = isWeakOrPlaceholderPrice(
    a.type,
    a.price ?? null,
    a.priceDisplay ?? null
  );
  const weakB = isWeakOrPlaceholderPrice(
    b.type,
    b.price ?? null,
    b.priceDisplay ?? null
  );
  if (weakA || weakB) return true;
  const pa = a.price;
  const pb = b.price;
  if (pa == null || pb == null || pa <= 0 || pb <= 0) return true;
  const ratio = Math.max(pa, pb) / Math.min(pa, pb);
  return ratio <= 1.45;
}

/**
 * Same ref + stored area is not enough; reject obvious different units.
 */
export function listingsCorroborateSameUnit(
  a: DuplicateCorroborationSlice,
  b: DuplicateCorroborationSlice
): boolean {
  if (a.type !== b.type) return false;

  const refA = (a.propertyRefNo ?? a.metadata?.propertyRefNo)?.trim();
  const refB = (b.propertyRefNo ?? b.metadata?.propertyRefNo)?.trim();
  if (!refA || refA !== refB) return false;

  const areaA = a.saleableArea ?? a.grossArea;
  const areaB = b.saleableArea ?? b.grossArea;
  if (areaA == null || areaB == null || areaA !== areaB) return false;

  if (!listingTitleAreaConsistentWithStored(a)) return false;
  if (!listingTitleAreaConsistentWithStored(b)) return false;

  const addrA = addressStreetKey(a.address);
  const addrB = addressStreetKey(b.address);
  if (addrA && addrB && addrA !== addrB) return false;

  if (!grossAreasCorroborate(a, b)) return false;
  if (!pricesCorroborate(a, b)) return false;

  return true;
}