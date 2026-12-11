import { prisma } from "@/lib/db";
import { parseImageUrlLinks } from "@/lib/image-urls";
import { getDistrictsForRegion } from "@/lib/hk-regions";
import {
  buildListingOrderBy,
  buildListingWhere,
} from "@/lib/listing-filter-query";
import { UNKNOWN_DISTRICT } from "@/lib/district-inference";
import {
  getDuplicateGroupKey,
  type DuplicateListingSlice,
} from "@/lib/listing-duplicate-key";
import {
  collapseDuplicateListingSlices,
  LISTING_COLLAPSE_SELECT,
  sortCollapseSlices,
  toCollapseSlice,
  type ListingCollapseSlice,
} from "@/lib/listing-collapse";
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
import type { Prisma } from "@prisma/client";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import { cache } from "react";

export type { ListingFilters } from "@/lib/listing-filters-shared";

function parseListingRecord<
  T extends {
    imageUrls: string;
    tags?: string;
    metadata?: string;
    orientation?: string | null;
    floorLevel?: string | null;
  },
>(item: T) {
  const rawTags = parseListingTags(item.tags);
  return {
    ...item,
    imageUrls: parseImageUrlLinks(item.imageUrls),
    tags: refineListingTags({
      tags: rawTags,
      orientation: item.orientation ?? null,
      floorLevel: item.floorLevel ?? null,
    }),
    metadata: parseListingMetadata(item.metadata) as ListingMetadata,
  };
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

const fetchCollapsedPublicListingSlices = cache(async (sortKey: H28Sort) => {
  return fetchCollapsedListingSlices(publicListingScopeWhere(), sortKey);
});

async function fetchCollapsedListingSlices(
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

export async function getListings(filters: ListingFilters = {}) {
  const requestedPage = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 12;
  const sortKey = (filters.sort ?? "latest") as H28Sort;
  const keywordIds = filters.q ? await listingIdsForKeywordQuery(filters.q) : null;
  const where = buildListingWhere({ ...filters, q: undefined }, keywordIds);

  const collapsed = await fetchCollapsedListingSlices(where, sortKey);
  const total = collapsed.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = clampListingPage(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;
  const pageSlices = collapsed.slice(skip, skip + pageSize);
  const pageIds = pageSlices.map((r) => r.id);

  const fullRows =
    pageIds.length === 0
      ? []
      : await prisma.propertyListing.findMany({
          where: { id: { in: pageIds } },
          include: { source: true },
        });
  const byId = new Map(fullRows.map((r) => [r.id, r]));
  const pageItems = pageIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => r != null)
    .map(parseListingRecord);

  const withDupes = await attachDuplicateGroupCounts(pageItems);

  return {
    items: withDupes,
    total,
    page,
    pageSize,
    totalPages,
  };
}

async function attachDuplicateGroupCounts<
  T extends {
    type: string;
    estate: string;
    saleableArea: number | null;
    grossArea: number | null;
    metadata: ListingMetadata;
  },
>(items: T[]): Promise<(T & { duplicateGroupSize: number })[]> {
  const uniqueKeys = new Map<
    string,
    { type: string; estate: string; ref: string; area: number }
  >();
  for (const item of items) {
    const key = getDuplicateGroupKey(item);
    if (!key) continue;
    const ref = item.metadata?.propertyRefNo?.trim();
    const area = item.saleableArea ?? item.grossArea;
    if (!ref || area == null) continue;
    uniqueKeys.set(key, {
      type: item.type,
      estate: item.estate,
      ref,
      area,
    });
  }

  const counts = new Map<string, number>();
  await Promise.all(
    [...uniqueKeys.entries()].map(async ([key, v]) => {
      const c = await prisma.propertyListing.count({
        where: {
          AND: [
            publicListingScopeWhere(),
            { type: v.type, estate: v.estate },
            {
              OR: [{ saleableArea: v.area }, { grossArea: v.area }],
            },
            { metadata: { contains: `"propertyRefNo":"${v.ref}"` } },
          ],
        },
      });
      counts.set(key, c);
    })
  );

  return items.map((item) => {
    const groupKey = getDuplicateGroupKey(item);
    return {
      ...item,
      duplicateGroupSize: groupKey ? counts.get(groupKey) ?? 1 : 1,
    };
  });
}

export async function getListingById(id: string) {
  const item = await prisma.propertyListing.findFirst({
    where: {
      AND: [publicListingScopeWhere(), { id }],
    },
    include: { source: true },
  });
  if (!item) return null;
  return parseListingRecord(item);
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

  return items.map(parseListingRecord);
}

export async function getEstateTransactions(estate: string, limit = 5) {
  return prisma.marketTransaction.findMany({
    where: { estate },
    orderBy: { transactionDate: "desc" },
    take: limit,
  });
}

export async function getListingCounts() {
  const collapsed = await fetchCollapsedPublicListingSlices("latest");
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