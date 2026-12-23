import type { ListingFilters } from "@/lib/listing-filters-shared";

function isEmptyFilterValue(v: unknown): boolean {
  if (v == null) return true;
  if (Array.isArray(v) && v.length === 0) return true;
  if (typeof v === "string" && v.trim() === "") return true;
  if (v === false) return true;
  return false;
}

/** True when DB where-clause is the public catalogue only (collapse cache eligible). */
export function listingFiltersUsePublicCollapseCache(
  filters: ListingFilters,
  keywordIds: string[] | null | undefined
): boolean {
  if (keywordIds != null) return false;
  if (filters.hideViewed) return false;

  const {
    page: _p,
    pageSize: _s,
    sort,
    areaType,
    ...rest
  } = filters;

  if (sort && sort !== "latest") return false;
  if (areaType && areaType !== "saleable") return false;
  if (rest.minPsf != null || rest.maxPsf != null || rest.maxMtrWalk != null) {
    return false;
  }
  if (rest.district) return false;

  return Object.values(rest).every(isEmptyFilterValue);
}