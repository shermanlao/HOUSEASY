import type { ListingCollapseSlice } from "@/lib/listing-collapse";
import {
  isUnknownDistrict,
  UNKNOWN_DISTRICT,
} from "@/lib/district-inference";
import type { EstateDistrictIndex } from "@/lib/estate-district-index";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import { resolveEstateAge } from "@/lib/listing-estate-age";
import { parseListingMetadata } from "@/lib/listing-metadata";
import { resolvePsfForAreaType } from "@/lib/listing-psf";
import type { ListingFilters } from "@/lib/listing-filters-shared";

export type PostCollapseFilterContext = {
  estateDistrictIndex?: EstateDistrictIndex;
};

function resolvedAgeForSlice(row: ListingCollapseSlice): number | null {
  return resolveEstateAge({
    estateAge: row.estateAge,
    title: row.title,
  });
}

export function countUnknownAgeIncluded(
  slices: ListingCollapseSlice[],
  filters: ListingFilters
): number | undefined {
  if (filters.minAge == null && filters.maxAge == null) return undefined;
  let count = 0;
  for (const row of slices) {
    if (resolvedAgeForSlice(row) == null) count += 1;
  }
  return count;
}

function agePassesResolved(row: ListingCollapseSlice, filters: ListingFilters): boolean {
  if (filters.minAge == null && filters.maxAge == null) return true;
  const age = resolvedAgeForSlice(row);
  if (age == null) return true;
  if (filters.minAge != null && age < filters.minAge) return false;
  if (filters.maxAge != null && age > filters.maxAge) return false;
  return true;
}

function resolvedDistrictForSlice(
  row: ListingCollapseSlice,
  ctx?: PostCollapseFilterContext
): string {
  const meta = parseListingMetadata(row.metadata);
  return resolveEffectiveLocation({
    district: row.district,
    estate: row.estate,
    title: row.title,
    description: row.description,
    address: row.address,
    metadata: meta,
    tags: row.tags,
    estateDistrictIndex: ctx?.estateDistrictIndex,
  }).district;
}

function districtFilterPasses(
  row: ListingCollapseSlice,
  filters: ListingFilters,
  ctx?: PostCollapseFilterContext
): boolean {
  if (!filters.district) return true;
  const resolved = resolvedDistrictForSlice(row, ctx);
  if (filters.district === UNKNOWN_DISTRICT) {
    return isUnknownDistrict(resolved);
  }
  return resolved === filters.district;
}

export function filterCollapsedListingSlices(
  slices: ListingCollapseSlice[],
  filters: ListingFilters,
  ctx?: PostCollapseFilterContext
): ListingCollapseSlice[] {
  const psfAreaType =
    filters.psfAreaType === "gross" ? "gross" : ("saleable" as const);

  return slices.filter((row) => {
    if (!districtFilterPasses(row, filters, ctx)) return false;
    if (!agePassesResolved(row, filters)) return false;

    if (filters.minPsf != null || filters.maxPsf != null) {
      const psf = resolvePsfForAreaType(row, psfAreaType);
      if (psf == null) return false;
      if (filters.minPsf != null && psf < filters.minPsf) return false;
      if (filters.maxPsf != null && psf > filters.maxPsf) return false;
    }

    if (filters.maxMtrWalk != null) {
      const mins = row.nearestMtrWalkMinutes;
      if (mins == null) return false;
      if (mins > filters.maxMtrWalk) return false;
    }

    return true;
  });
}