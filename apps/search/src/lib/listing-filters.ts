/** @deprecated Import from listing-filters-shared (client) or listing-filter-query (server). */
export type {
  AreaType,
  FilterMode,
  ListingFilters,
} from "@/lib/listing-filters-shared";

export {
  parseListingSearchParams,
  serializeListingSearchParams,
  buildListingFilterHref,
  getFilterGroups,
  getSortOptions,
  getTagMode,
  cycleTagMode,
  toggleTagInFilters,
} from "@/lib/listing-filters-shared";

export { buildListingWhere, buildListingOrderBy } from "@/lib/listing-filter-query";

export { getRegionForDistrict } from "@/lib/hk-regions";
