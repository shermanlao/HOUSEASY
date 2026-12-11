import type { Prisma } from "@prisma/client";
import { compareListingsForSort } from "@/lib/listing-filter-query";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import {
  getDuplicateGroupKey,
  type DuplicateListingSlice,
} from "@/lib/listing-duplicate-key";
import { parseListingMetadata, type ListingMetadata } from "@/lib/listing-metadata";

/** Fields needed to sort, dedupe, and count — not full listing payloads. */
export const LISTING_COLLAPSE_SELECT = {
  id: true,
  type: true,
  sourceId: true,
  estate: true,
  saleableArea: true,
  grossArea: true,
  metadata: true,
  price: true,
  priceDisplay: true,
  postedAt: true,
  sourceUpdatedAt: true,
  fetchedAt: true,
} satisfies Prisma.PropertyListingSelect;

export type ListingCollapseRow = {
  id: string;
  type: string;
  sourceId: string;
  estate: string;
  saleableArea: number | null;
  grossArea: number | null;
  metadata: string;
  price: number | null;
  priceDisplay: string;
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
  fetchedAt: Date;
};

export type ListingCollapseSlice = DuplicateListingSlice & {
  id: string;
  sourceId: string;
  price: number | null;
  priceDisplay: string;
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
  fetchedAt: Date;
  metadata: ListingMetadata;
};

export function toCollapseSlice(row: ListingCollapseRow): ListingCollapseSlice {
  return {
    id: row.id,
    type: row.type,
    sourceId: row.sourceId,
    estate: row.estate,
    saleableArea: row.saleableArea,
    grossArea: row.grossArea,
    price: row.price,
    priceDisplay: row.priceDisplay,
    postedAt: row.postedAt,
    sourceUpdatedAt: row.sourceUpdatedAt,
    fetchedAt: row.fetchedAt,
    metadata: parseListingMetadata(row.metadata),
  };
}

function listingSortTime(row: ListingCollapseSlice): number {
  return (
    row.postedAt?.getTime() ??
    row.sourceUpdatedAt?.getTime() ??
    row.fetchedAt.getTime()
  );
}

export function compareListingsForCollapseSort(
  a: ListingCollapseSlice,
  b: ListingCollapseSlice,
  sort: H28Sort
): number {
  if (sort === "price_asc" || sort === "price_desc") {
    return compareListingsForSort(a, b, sort);
  }
  const dt = listingSortTime(b) - listingSortTime(a);
  if (dt !== 0) return dt;
  return b.id.localeCompare(a.id);
}

export function collapseDuplicateListingSlices<T extends ListingCollapseSlice>(
  items: T[]
): T[] {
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
    if (listingSortTime(item) > listingSortTime(existing)) {
      collapsed[existingIdx] = item;
    }
  }

  return collapsed;
}

export function sortCollapseSlices<T extends ListingCollapseSlice>(
  items: T[],
  sort: H28Sort
): T[] {
  return [...items].sort((a, b) => compareListingsForCollapseSort(a, b, sort));
}