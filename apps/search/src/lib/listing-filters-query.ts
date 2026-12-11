import type { ListingFilters } from "@/lib/listing-filters-shared";

/** True when filters only affect pagination/sort — collapse can use the public cache. */
export function listingFiltersUsePublicCollapseCache(
  filters: ListingFilters,
  keywordIds: string[] | null | undefined
): boolean {
  if (keywordIds != null) return false;
  const {
    page: _p,
    pageSize: _s,
    sort: _sort,
    ...rest
  } = filters;
  return Object.values(rest).every((v) => {
    if (v == null) return true;
    if (Array.isArray(v) && v.length === 0) return true;
    if (typeof v === "string" && v.trim() === "") return true;
    return false;
  });
}