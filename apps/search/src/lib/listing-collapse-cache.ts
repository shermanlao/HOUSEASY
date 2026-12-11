import { unstable_cache } from "next/cache";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import {
  collapseDuplicateListingSlices,
  LISTING_COLLAPSE_SELECT,
  sortCollapseSlices,
  toCollapseSlice,
  type ListingCollapseSlice,
} from "@/lib/listing-collapse";
import { buildListingOrderBy } from "@/lib/listing-filter-query";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

async function loadCollapsedSlices(
  where: Prisma.PropertyListingWhereInput,
  sortKey: H28Sort
): Promise<ListingCollapseSlice[]> {
  const slices = await prisma.propertyListing.findMany({
    where,
    select: LISTING_COLLAPSE_SELECT,
    orderBy:
      sortKey === "price_asc" || sortKey === "price_desc"
        ? undefined
        : buildListingOrderBy(sortKey),
  });
  const parsed = slices.map(toCollapseSlice);
  const sorted = sortCollapseSlices(parsed, sortKey);
  return collapseDuplicateListingSlices(sorted);
}

/** Cached collapse for the default public catalogue (no filters). */
export function getCachedPublicCollapsedSlices(
  sortKey: H28Sort
): Promise<ListingCollapseSlice[]> {
  return unstable_cache(
    async () => loadCollapsedSlices(publicListingScopeWhere(), sortKey),
    ["houseasy-public-listing-collapse", sortKey],
    { revalidate: 90 }
  )();
}

export async function getCollapsedListingSlices(
  where: Prisma.PropertyListingWhereInput,
  sortKey: H28Sort,
  options?: { usePublicCache?: boolean }
): Promise<ListingCollapseSlice[]> {
  if (options?.usePublicCache) {
    return getCachedPublicCollapsedSlices(sortKey);
  }
  return loadCollapsedSlices(where, sortKey);
}