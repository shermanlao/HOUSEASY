import { prisma } from "@/lib/db";
import { parseImageUrlLinks } from "@/lib/image-urls";
import { getDistrictsForRegion } from "@/lib/hk-regions";
import {
  buildListingOrderBy,
  buildListingWhere,
  compareListingsForSort,
} from "@/lib/listing-filter-query";
import { UNKNOWN_DISTRICT } from "@/lib/district-inference";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import type { ListingFilters } from "@/lib/listing-filters-shared";
import { clampListingPage } from "@/lib/listings-pagination";
import {
  parseListingMetadata,
  parseListingTags,
  type ListingMetadata,
} from "@/lib/listing-metadata";

export type { ListingFilters } from "@/lib/listing-filters-shared";

function parseListingRecord<T extends { imageUrls: string; tags?: string; metadata?: string }>(
  item: T
) {
  return {
    ...item,
    imageUrls: parseImageUrlLinks(item.imageUrls),
    tags: parseListingTags(item.tags),
    metadata: parseListingMetadata(item.metadata) as ListingMetadata,
  };
}

export async function getDistinctDistricts(region?: string) {
  const where =
    region && ["香港島", "九龍", "新界", "離島"].includes(region)
      ? {
          OR: [
            { metadata: { contains: `"region":"${region}"` } },
            { district: { in: getDistrictsForRegion(region as "香港島" | "九龍" | "新界" | "離島") } },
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

export async function getListings(filters: ListingFilters = {}) {
  const requestedPage = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 12;
  const where = buildListingWhere(filters);
  const orderBy = buildListingOrderBy(filters.sort);

  const total = await prisma.propertyListing.count({ where });
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = clampListingPage(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;

  let items = await prisma.propertyListing.findMany({
    where,
    include: { source: true },
    orderBy,
    skip,
    take: pageSize,
  });

  const sortKey = filters.sort ?? "latest";
  if (sortKey === "price_asc" || sortKey === "price_desc") {
    items = [...items].sort((a, b) => compareListingsForSort(a, b, sortKey));
  }

  const parsed = items.map(parseListingRecord);
  const withDupes = await attachDuplicateGroupCounts(parsed);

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
    metadata: ListingMetadata;
  },
>(items: T[]): Promise<(T & { duplicateGroupSize: number })[]> {
  const uniqueKeys = new Map<
    string,
    { type: string; estate: string; ref: string }
  >();
  for (const item of items) {
    const ref = item.metadata?.propertyRefNo?.trim();
    if (!ref || !item.estate?.trim()) continue;
    const key = `${item.type}|${item.estate}|${ref}`;
    uniqueKeys.set(key, { type: item.type, estate: item.estate, ref });
  }

  const counts = new Map<string, number>();
  await Promise.all(
    [...uniqueKeys.entries()].map(async ([key, v]) => {
      const c = await prisma.propertyListing.count({
        where: {
          AND: [
            publicListingScopeWhere(),
            { type: v.type, estate: v.estate },
            { metadata: { contains: `"propertyRefNo":"${v.ref}"` } },
          ],
        },
      });
      counts.set(key, c);
    })
  );

  return items.map((item) => {
    const ref = item.metadata?.propertyRefNo?.trim();
    const groupKey =
      ref && item.estate ? `${item.type}|${item.estate}|${ref}` : null;
    return {
      ...item,
      duplicateGroupSize: groupKey ? counts.get(groupKey) ?? 1 : 1,
    };
  });
}

export async function getListingById(id: string) {
  const item = await prisma.propertyListing.findUnique({
    where: { id },
    include: { source: true },
  });
  if (!item) return null;
  return parseListingRecord(item);
}

export async function getRelatedListings(estate: string, excludeId: string, limit = 6) {
  const items = await prisma.propertyListing.findMany({
    where: {
      estate,
      id: { not: excludeId },
    },
    orderBy: [{ postedAt: "desc" }, { sourceUpdatedAt: "desc" }, { fetchedAt: "desc" }],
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
    prisma.propertyListing.count({ where: { type: "sale" } }),
    prisma.propertyListing.count({ where: { type: "rent" } }),
    prisma.propertyListing.count({ where: { sourceId: "28hse" } }),
    prisma.propertyListing.count({ where: { sourceId: "squarefoot" } }),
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
