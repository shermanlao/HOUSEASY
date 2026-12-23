import type { ListingMetadata } from "@/lib/listing-metadata";
import { GENERIC_ESTATE_LABELS } from "@/lib/estate-district-index";
import { isPlaceholderPropertyRefNo } from "@/lib/listing-duplicate-corroboration";

export interface DuplicateListingSlice {
  type: string;
  estate: string;
  saleableArea: number | null;
  grossArea: number | null;
  propertyRefNo?: string | null;
  metadata?: ListingMetadata;
}

/** Scraped refs are often single letters (C/M/E) or very short — unsafe for grouping. */
export function isReliablePropertyRefNo(ref: string, estate: string): boolean {
  const t = ref.trim();
  if (t.length < 4) return false;
  const estateTrim = estate.trim();
  if (GENERIC_ESTATE_LABELS.has(estateTrim)) return false;
  if (/^\d+$/.test(t) && t.length >= 4) return true;
  if (/^[A-Za-z0-9]{4,}$/.test(t) && /[0-9]/.test(t)) return true;
  if (t.length >= 6 && /^[A-Za-z0-9-]+$/.test(t)) return true;
  return false;
}

function duplicateArea(listing: DuplicateListingSlice): number | null {
  return listing.saleableArea ?? listing.grossArea;
}

function propertyRef(listing: DuplicateListingSlice): string | null {
  return (listing.propertyRefNo ?? listing.metadata?.propertyRefNo)?.trim() ?? null;
}

/** First-pass collapse key: same estate label + ref + area. */
export function getEstateScopedDuplicateKey(
  listing: DuplicateListingSlice
): string | null {
  const ref = propertyRef(listing);
  const estate = listing.estate?.trim() ?? "";
  if (!ref || !estate) return null;
  if (!isReliablePropertyRefNo(ref, estate)) return null;
  const area = duplicateArea(listing);
  if (area == null) return null;
  return `${listing.type}|${estate}|${ref}|${area}`;
}

/**
 * Cross-estate bucket for reliable, non-placeholder refs; corroboration still required.
 */
export function getCrossEstateDuplicateBucketKey(
  listing: DuplicateListingSlice
): string | null {
  const ref = propertyRef(listing);
  const estate = listing.estate?.trim() ?? "";
  if (!ref || !estate) return null;
  if (isPlaceholderPropertyRefNo(ref)) return null;
  if (!isReliablePropertyRefNo(ref, estate)) return null;
  const area = duplicateArea(listing);
  if (area == null) return null;
  return `${listing.type}|${ref}|${area}`;
}

/**
 * Stable key for duplicate counts / hide-viewed (estate-scoped key on card).
 * Cross-estate siblings share count via DB corroboration in queries.ts.
 */
export function getDuplicateGroupKey(listing: DuplicateListingSlice): string | null {
  return getEstateScopedDuplicateKey(listing);
}

export function countDuplicateGroups<T extends DuplicateListingSlice>(
  items: T[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = getDuplicateGroupKey(item);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}