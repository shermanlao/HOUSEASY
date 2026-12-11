import { prisma } from "@/lib/db";
import { parseImageUrlLinks } from "@/lib/image-urls";
import { getDistrictsForRegion } from "@/lib/hk-regions";
import {
  buildListingOrderBy,
  buildListingWhere,
  compareListingsForSort,
} from "@/lib/listing-filter-query";
import { UNKNOWN_DISTRICT } from "@/lib/district-inference";
import {
  getDuplicateGroupKey,
  type DuplicateListingSlice,
} from "@/lib/listing-duplicate-key";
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

function collapseDuplicateListings<
  T extends DuplicateListingSlice & { postedAt: Date | null; fetchedAt: Date },
>(items: T[]): T[] {
  const collapsed: T[] = [];
  const indexByKey = new Map<string, number>();

  for (const item of items) {
    const key = getDuplicateGroupKey(item);
    if (!key) {
      collapsed.push(item);
      continue;
    }
    const existingIdx = indexByKey.get(key);
    if (existingIdx == null) {
      indexByKey.set(key, collapsed.length);
      collapsed.push(item);
      continue;
    }
    const existing = collapsed[existingIdx];
    const itemTime = item.postedAt?.getTime() ?? item.fetchedAt.getTime();
    const existingTime =
      existing.postedAt?.getTime() ?? existing.fetchedAt.getTime();
    if (itemTime > existingTime) {
      collapsed[existingIdx] = item;
    }
  }

  return collapsed;
}

export async function getListings(filters: ListingFilters = {}) {
  const requestedPage = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 12;
  const sortKey = filters.sort ?? "latest";
  const keywordIds = filters.q ? await listingIdsForKeywordQuery(filters.q) : null;
  const where = buildListingWhere({ ...filters, q: undefined }, keywordIds);

  const total = await prisma.propertyListing.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = clampListingPage(requestedPage, totalPages);

  let items;
  if (sortKey === "price_asc" || sortKey === "price_desc") {
    const candidates = await prisma.propertyListing.findMany({
      where,
      select: {
        id: true,
        price: true,
        priceDisplay: true,
        type: true,
        postedAt: true,
      },
    });
    candidates.sort((a, b) =>
      compareListingsForSort(
        {
          price: a.price,
          priceDisplay: a.priceDisplay,
          type: a.type,
          postedAt: a.postedAt,
          id: a.id,
        },
        {
          price: b.price,
          priceDisplay: b.priceDisplay,
          type: b.type,
          postedAt: b.postedAt,
          id: b.id,
        },
        sortKey
      )
    );
    const skip = (page - 1) * pageSize;
    const pageIds = candidates.slice(skip, skip + pageSize).map((c) => c.id);
    const fetched = await prisma.propertyListing.findMany({
      where: { id: { in: pageIds } },
      include: { source: true },
    });
    const byId = new Map(fetched.map((row) => [row.id, row]));
    items = pageIds.map((id) => byId.get(id)).filter(Boolean) as typeof fetched;
  } else {
    const skip = (page - 1) * pageSize;
    items = await prisma.propertyListing.findMany({
      where,
      include: { source: true },
      orderBy: buildListingOrderBy(sortKey),
      skip,
      take: pageSize,
    });
  }

  const parsed = items.map(parseListingRecord);
  const collapsed = collapseDuplicateListings(parsed);
  const withDupes = await attachDuplicateGroupCounts(collapsed);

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
              OR: [
                { saleableArea: v.area },
                { grossArea: v.area },
              ],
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
  const [sale, rent, h28, squarefoot] = await Promise.all([
    prisma.propertyListing.count({
      where: { AND: [publicListingScopeWhere(), { type: "sale" }] },
    }),
    prisma.propertyListing.count({
      where: { AND: [publicListingScopeWhere(), { type: "rent" }] },
    }),
    prisma.propertyListing.count({
      where: { AND: [publicListingScopeWhere(), { sourceId: "28hse" }] },
    }),
    prisma.propertyListing.count({
      where: { AND: [publicListingScopeWhere(), { sourceId: "squarefoot" }] },
    }),
  ]);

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