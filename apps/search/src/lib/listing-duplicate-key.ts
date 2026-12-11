import type { ListingMetadata } from "@/lib/listing-metadata";

export interface DuplicateListingSlice {
  type: string;
  estate: string;
  saleableArea: number | null;
  grossArea: number | null;
  metadata?: ListingMetadata;
}

/**
 * Reliable duplicate key: same 物業編號 within same estate and listing type.
 * Without ref no, we do not group (avoid false positives).
 */
export function getDuplicateGroupKey(listing: DuplicateListingSlice): string | null {
  const ref = listing.metadata?.propertyRefNo?.trim();
  if (!ref) return null;
  const estate = listing.estate?.trim();
  if (!estate) return null;
  const area = listing.saleableArea ?? listing.grossArea;
  if (area == null) return null;
  return `${listing.type}|${estate}|${ref}|${area}`;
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