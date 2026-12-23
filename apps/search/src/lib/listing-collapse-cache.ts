import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import {
  collapseDuplicateListingSlices,
  LISTING_COLLAPSE_SELECT,
  sortCollapseSlices,
  toCollapseSlice,
  type ListingCollapseSlice,
} from "@/lib/listing-collapse";
import {
  buildListingOrderBy,
  CLIENT_SORTED_LISTING_SORTS,
} from "@/lib/listing-filter-query";
import { prisma } from "@/lib/db";
import type { Prisma } from "@prisma/client";

const PUBLIC_CACHE_TTL_MS = 90_000;

/** In-process only (Next unstable_cache 2MB limit cannot hold ~20k collapse rows). */
const publicCollapseMemory = new Map<
  H28Sort,
  { slices: ListingCollapseSlice[]; expiresAt: number }
>();

export function invalidatePublicListingCollapseCache(): void {
  publicCollapseMemory.clear();
}

async function loadCollapsedSlices(
  where: Prisma.PropertyListingWhereInput,
  sortKey: H28Sort
): Promise<ListingCollapseSlice[]> {
  const slices = await prisma.propertyListing.findMany({
    where,
    select: LISTING_COLLAPSE_SELECT,
    orderBy: CLIENT_SORTED_LISTING_SORTS.has(sortKey)
      ? undefined
      : buildListingOrderBy(sortKey),
  });
  const parsed = slices.map(toCollapseSlice);
  const collapsed = collapseDuplicateListingSlices(parsed);
  return sortCollapseSlices(collapsed, sortKey);
}

function getMemoryCachedPublic(sortKey: H28Sort): ListingCollapseSlice[] | null {
  const entry = publicCollapseMemory.get(sortKey);
  if (!entry || entry.expiresAt < Date.now()) {
    if (entry) publicCollapseMemory.delete(sortKey);
    return null;
  }
  return entry.slices;
}

function setMemoryCachedPublic(
  sortKey: H28Sort,
  slices: ListingCollapseSlice[]
): void {
  publicCollapseMemory.set(sortKey, {
    slices,
    expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
  });
}

export async function getCollapsedListingSlices(
  where: Prisma.PropertyListingWhereInput,
  sortKey: H28Sort,
  options?: { usePublicCache?: boolean }
): Promise<ListingCollapseSlice[]> {
  if (options?.usePublicCache) {
    const hit = getMemoryCachedPublic(sortKey);
    if (hit) return hit;
    const loaded = await loadCollapsedSlices(publicListingScopeWhere(), sortKey);
    setMemoryCachedPublic(sortKey, loaded);
    return loaded;
  }
  return loadCollapsedSlices(where, sortKey);
}