import type { ListingMetadata } from "@/lib/listing-metadata";
import { GENERIC_ESTATE_LABELS } from "@/lib/estate-district-index";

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

/**
 * Reliable duplicate key: same 物業編號 within same estate and listing type.
 * Without a strong ref no, we do not group (avoid false positives).
 */
export function getDuplicateGroupKey(listing: DuplicateListingSlice): string | null {
  const ref = (listing.propertyRefNo ?? listing.metadata?.propertyRefNo)?.trim();
  if (!ref || !listing.estate?.trim()) return null;
  if (!isReliablePropertyRefNo(ref, listing.estate)) return null;
  const area = listing.saleableArea ?? listing.grossArea;
  if (area == null) return null;
  return `${listing.type}|${listing.estate.trim()}|${ref}|${area}`;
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