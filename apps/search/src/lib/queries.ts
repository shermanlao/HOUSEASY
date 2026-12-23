import { prisma } from "@/lib/db";
import { parseImageUrlLinks } from "@/lib/image-urls";
import { getDistrictsForRegion } from "@/lib/hk-regions";
import {
  buildListingOrderBy,
  buildListingWhereWithInferred,
} from "@/lib/listing-filter-query";
import {
  isUnknownDistrict,
  isUnknownEstate,
  UNKNOWN_DISTRICT,
} from "@/lib/district-inference";
import { getUnknownDistrictResolutionCache } from "@/lib/listing-unknown-district-cache";
import {
  isPlaceholderPropertyRefNo,
  listingsCorroborateSameUnit,
} from "@/lib/listing-duplicate-corroboration";
import {
  getDuplicateGroupKey,
  getEstateScopedDuplicateKey,
} from "@/lib/listing-duplicate-key";
import type { ListingCollapseSlice } from "@/lib/listing-collapse";
import { getCollapsedListingSlices } from "@/lib/listing-collapse-cache";
import { listingFiltersUsePublicCollapseCache } from "@/lib/listing-filters-query";
import { listingIdsForKeywordQuery } from "@/lib/keyword-search";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import { refineListingTags } from "@/lib/listing-tag-refine";
import type { ListingFilters } from "@/lib/listing-filters-shared";
import { clampListingPage } from "@/lib/listings-pagination";
import {
  parseListingMetadata,
  parseListingTags,
  type ListingMetadata,
} from "@/lib/listing-metadata";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import {
  filterCollapsedSlicesForViewed,
  type ViewedExclusionInput,
} from "@/lib/listing-viewed-filter";
import {
  countUnknownAgeIncluded,
  filterCollapsedListingSlices,
} from "@/lib/listing-post-collapse-filters";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import { getEstateDistrictIndex } from "@/lib/listing-estate-index-cache";

export type { ListingFilters } from "@/lib/listing-filters-shared";

function applyEffectiveLocation<
  T extends {
    district: string;
    estate: string;
    title: string;
    description?: string | null;
    address?: string | null;
    tags?: string[] | string;
    metadata?: ListingMetadata;
  },
>(item: T, index?: Awaited<ReturnType<typeof getEstateDistrictIndex>>) {
  const tags = Array.isArray(item.tags)
    ? item.tags
    : parseListingTags(typeof item.tags === "string" ? item.tags : undefined);
  const effective = resolveEffectiveLocation({
    district: item.district,
    estate: item.estate,
    title: item.title,
    description: item.description,
    address: item.address,
    metadata: item.metadata,
    tags,
    estateDistrictIndex: index,
  });
  const metadata = {
    ...(item.metadata ?? {}),
    ...(effective.region ? { region: effective.region } : {}),
    ...(effective.districtInferred ? { districtInferred: true } : {}),
  };
  return {
    ...item,
    district: effective.district,
    estate: effective.estate,
    metadata,
  };
}

function parseListingRecord<
  T extends {
    district: string;
    estate: string;
    title: string;
    description?: string | null;
    address?: string | null;
    imageUrls: string;
    tags?: string;
    metadata?: string;
    orientation?: string | null;
    floorLevel?: string | null;
    propertyRefNo?: string | null;
  },
>(item: T, index?: Awaited<ReturnType<typeof getEstateDistrictIndex>>) {
  const rawTags = parseListingTags(item.tags);
  const metadata = parseListingMetadata(item.metadata) as ListingMetadata;
  if (!metadata.propertyRefNo && item.propertyRefNo?.trim()) {
    metadata.propertyRefNo = item.propertyRefNo.trim();
  }
  const parsed = {
    ...item,
    imageUrls: parseImageUrlLinks(item.imageUrls),
    tags: refineListingTags({
      tags: rawTags,
      orientation: item.orientation ?? null,
      floorLevel: item.floorLevel ?? null,
    }),
    metadata,
  };
  return applyEffectiveLocation(parsed, index);
}

function listingRowNeedsEstateHistogram(row: {
  district: string;
  estate: string;
}): boolean {
  return isUnknownDistrict(row.district);
}

function countsFromCollapsed(collapsed: ListingCollapseSlice[]) {
  let sale = 0;
  let rent = 0;
  let h28 = 0;
  let squarefoot = 0;
  for (const row of collapsed) {
    if (row.type === "sale") sale += 1;
    if (row.type === "rent") rent += 1;
    if (row.sourceId === "28hse") h28 += 1;
    if (row.sourceId === "squarefoot") squarefoot += 1;
  }
  return { sale, rent, h28, squarefoot };
}

async function fetchFullListingsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const fullRows = await prisma.propertyListing.findMany({
    where: { id: { in: ids } },
    include: { source: true },
  });
  const byId = new Map(fullRows.map((r) => [r.id, r]));
  let estateDistrictIndex: Awaited<
    ReturnType<typeof getEstateDistrictIndex>
  > | null = null;
  const getIndex = async () => {
    if (!estateDistrictIndex) {
      estateDistrictIndex = await getEstateDistrictIndex();
    }
    return estateDistrictIndex;
  };
  const out = [];
  for (const id of ids) {
    const row = byId.get(id);
    if (!row) continue;
    const index = listingRowNeedsEstateHistogram(row)
      ? await getIndex()
      : undefined;
    out.push(parseListingRecord(row, index));
  }
  return out;
}

export async function getDistinctDistricts(region?: string) {
  const where =
    region && ["香港島", "九龍", "新界", "離島"].includes(region)
      ? {
          OR: [
            { metadata: { contains: `"region":"${region}"` } },
            {
              district: {
                in: getDistrictsForRegion(
                  region as "香港島" | "九龍" | "新界" | "離島"
                ),
              },
            },
          ],
        }
      : {};

  const rows = await prisma.propertyListing.findMany({
    where,
    select: { district: true },
    distinct: ["district"],
    orderBy: { district: "asc" },
  });

  return rows
    .map((r) => r.district)
    .filter((d) => d && d !== UNKNOWN_DISTRICT);
}

export async function getHomePageListingData() {
  const collapsed = await getCollapsedListingSlices(
    publicListingScopeWhere(),
    "latest",
    { usePublicCache: true }
  );
  const counts = countsFromCollapsed(collapsed);
  const pageSize = 6;
  const pageIds = collapsed.slice(0, pageSize).map((r) => r.id);
  const items = await attachDuplicateGroupCounts(
    await fetchFullListingsByIds(pageIds)
  );
  return {
    counts,
    featured: {
      items,
      total: collapsed.length,
      page: 1,
      pageSize,
      totalPages: Math.max(1, Math.ceil(collapsed.length / pageSize)),
    },
  };
}

export async function getListings(
  filters: ListingFilters = {},
  viewedExclusion?: ViewedExclusionInput
) {
  const requestedPage = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 12;
  const sortKey = (filters.sort ?? "latest") as H28Sort;
  const keywordIds = filters.q ? await listingIdsForKeywordQuery(filters.q) : null;
  const where = await buildListingWhereWithInferred(
    { ...filters, q: undefined },
    keywordIds
  );
  const usePublicCache = listingFiltersUsePublicCollapseCache(filters, keywordIds);

  let collapsed = await getCollapsedListingSlices(where, sortKey, {
    usePublicCache,
  });

  if (filters.district === UNKNOWN_DISTRICT) {
    const cache = await getUnknownDistrictResolutionCache();
    collapsed = collapsed.filter((row) => cache.isStillUnknown(row.id));
  }

  const filtersForPostCollapse = { ...filters, district: undefined };

  const needsPostCollapse =
    filters.minPsf != null ||
    filters.maxPsf != null ||
    filters.maxMtrWalk != null ||
    filters.minAge != null ||
    filters.maxAge != null;

  let ageFilterUnknownIncluded: number | undefined;
  if (needsPostCollapse) {
    collapsed = filterCollapsedListingSlices(collapsed, filtersForPostCollapse, {});
  }
  if (filters.minAge != null || filters.maxAge != null) {
    ageFilterUnknownIncluded = countUnknownAgeIncluded(collapsed, filters);
  }

  let hideViewedHiddenCount: number | undefined;
  let totalBeforeHideViewed: number | undefined;
  if (filters.hideViewed && viewedExclusion) {
    totalBeforeHideViewed = collapsed.length;
    const { filtered, hiddenCount } = filterCollapsedSlicesForViewed(
      collapsed,
      viewedExclusion
    );
    collapsed = filtered;
    hideViewedHiddenCount = hiddenCount;
  }

  const total = collapsed.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = clampListingPage(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;
  const pageIds = collapsed.slice(skip, skip + pageSize).map((r) => r.id);
  const pageItems = await attachDuplicateGroupCounts(
    await fetchFullListingsByIds(pageIds)
  );

  return {
    items: pageItems,
    total,
    page,
    pageSize,
    totalPages,
    hideViewedHiddenCount,
    totalBeforeHideViewed,
    ageFilterUnknownIncluded,
  };
}

async function countCorroboratingDuplicateListings<
  T extends {
    type: string;
    estate: string;
    saleableArea: number | null;
    grossArea: number | null;
    propertyRefNo?: string | null;
    metadata: ListingMetadata;
    address?: string | null;
    title?: string;
    price: number | null;
    priceDisplay: string;
  },
>(anchor: T): Promise<number> {
  const ref = (anchor.propertyRefNo ?? anchor.metadata?.propertyRefNo)?.trim();
  const area = anchor.saleableArea ?? anchor.grossArea;
  if (!ref || area == null || !getDuplicateGroupKey(anchor)) return 1;

  const candidates = await prisma.propertyListing.findMany({
    where: {
      AND: [
        publicListingScopeWhere(),
        { type: anchor.type },
        {
          OR: [{ saleableArea: area }, { grossArea: area }],
        },
        {
          OR: [
            { propertyRefNo: ref },
            { metadata: { contains: `"propertyRefNo":"${ref}"` } },
          ],
        },
      ],
    },
    select: {
      type: true,
      estate: true,
      saleableArea: true,
      grossArea: true,
      propertyRefNo: true,
      metadata: true,
      address: true,
      title: true,
      price: true,
      priceDisplay: true,
    },
  });

  let count = 0;
  for (const row of candidates) {
    const meta = parseListingMetadata(row.metadata);
    const slice = {
      type: row.type,
      estate: row.estate,
      saleableArea: row.saleableArea,
      grossArea: row.grossArea,
      propertyRefNo: row.propertyRefNo?.trim() || meta.propertyRefNo || null,
      metadata: meta,
      address: row.address,
      title: row.title,
      price: row.price,
      priceDisplay: row.priceDisplay,
    };
    if (!listingsCorroborateSameUnit(anchor, slice)) continue;
    if (isPlaceholderPropertyRefNo(ref)) {
      const anchorKey = getEstateScopedDuplicateKey(anchor);
      const candidateKey = getEstateScopedDuplicateKey(slice);
      if (!anchorKey || anchorKey !== candidateKey) continue;
    }
    count += 1;
  }
  return Math.max(count, 1);
}

async function attachDuplicateGroupCounts<
  T extends {
    id: string;
    type: string;
    estate: string;
    saleableArea: number | null;
    grossArea: number | null;
    propertyRefNo?: string | null;
    metadata: ListingMetadata;
    address?: string | null;
    title?: string;
    price: number | null;
    priceDisplay: string;
  },
>(items: T[]): Promise<(T & { duplicateGroupSize: number })[]> {
  const counts = new Map<string, number>();
  await Promise.all(
    items.map(async (item) => {
      counts.set(item.id, await countCorroboratingDuplicateListings(item));
    })
  );

  return items.map((item) => ({
    ...item,
    duplicateGroupSize: counts.get(item.id) ?? 1,
  }));
}

export async function getListingById(id: string) {
  const item = await prisma.propertyListing.findFirst({
    where: {
      AND: [publicListingScopeWhere(), { id }],
    },
    include: { source: true },
  });
  if (!item) return null;
  const index = listingRowNeedsEstateHistogram(item)
    ? await getEstateDistrictIndex()
    : undefined;
  return parseListingRecord(item, index);
}

export async function getRelatedListings(
  estate: string,
  excludeId: string,
  limit = 6
) {
  const items = await prisma.propertyListing.findMany({
    where: {
      AND: [
        publicListingScopeWhere(),
        { estate, id: { not: excludeId } },
      ],
    },
    orderBy: [
      { postedAt: "desc" },
      { sourceUpdatedAt: "desc" },
      { fetchedAt: "desc" },
    ],
    take: limit,
  });

  let estateDistrictIndex: Awaited<
    ReturnType<typeof getEstateDistrictIndex>
  > | null = null;
  const out = [];
  for (const row of items) {
    const index = listingRowNeedsEstateHistogram(row)
      ? (estateDistrictIndex ??= await getEstateDistrictIndex())
      : undefined;
    out.push(parseListingRecord(row, index));
  }
  return out;
}

/** @deprecated Prefer getHomePageListingData for a single collapse pass. */
export async function getListingCounts() {
  const collapsed = await getCollapsedListingSlices(
    publicListingScopeWhere(),
    "latest",
    { usePublicCache: true }
  );
  return countsFromCollapsed(collapsed);
}

export async function getEstateTransactions(estate: string, limit = 5) {
  return prisma.marketTransaction.findMany({
    where: { estate },
    orderBy: { transactionDate: "desc" },
    take: limit,
  });
}

export async function getMarketStats() {
  const [transactions, stocks, sources] = await Promise.all([
    prisma.marketTransaction.findMany({
      include: { source: true },
      orderBy: { transactionDate: "desc" },
      take: 50,
    }),
    prisma.estateStock.findMany({
      include: { source: true },
      orderBy: { totalUnits: "desc" },
      take: 20,
    }),
    prisma.dataSource.findMany(),
  ]);

  const avgPricePerSqft =
    transactions.length > 0
      ? Math.round(
          transactions
            .filter((t) => t.pricePerSqft != null)
            .reduce((sum, t) => sum + (t.pricePerSqft ?? 0), 0) /
            transactions.filter((t) => t.pricePerSqft != null).length
        )
      : null;

  const districtStats: Record<string, { count: number; totalPrice: number }> = {};
  for (const tx of transactions) {
    const entry = districtStats[tx.district] ?? { count: 0, totalPrice: 0 };
    entry.count += 1;
    entry.totalPrice += tx.price;
    districtStats[tx.district] = entry;
  }

  return {
    transactions,
    stocks,
    sources,
    avgPricePerSqft,
    transactionCount: transactions.length,
    stockCount: stocks.length,
    districtStats,
  };
}