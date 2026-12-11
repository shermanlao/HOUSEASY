import { getDuplicateGroupKey } from "@/lib/listing-duplicate-key";
import type { ListingCollapseSlice } from "@/lib/listing-collapse";

export interface ViewedExclusionInput {
  listingIds?: string[];
  duplicateKeys?: string[];
}

export function filterCollapsedSlicesForViewed<T extends ListingCollapseSlice>(
  slices: T[],
  exclusion: ViewedExclusionInput | undefined
): { filtered: T[]; hiddenCount: number } {
  if (!exclusion?.listingIds?.length && !exclusion?.duplicateKeys?.length) {
    return { filtered: slices, hiddenCount: 0 };
  }
  const idSet = new Set(exclusion.listingIds ?? []);
  const keySet = new Set(exclusion.duplicateKeys ?? []);
  const before = slices.length;
  const filtered = slices.filter((row) => {
    if (idSet.has(row.id)) return false;
    const key = getDuplicateGroupKey(row);
    if (key && keySet.has(key)) return false;
    return true;
  });
  return { filtered, hiddenCount: before - filtered.length };
}