import type { Prisma } from "@prisma/client";
import { compareListingsForSort } from "@/lib/listing-filter-query";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import { parseListingMetadata } from "@/lib/listing-metadata";
import {
  getDuplicateGroupKey,
  type DuplicateListingSlice,
} from "@/lib/listing-duplicate-key";

/** Fields needed to sort, dedupe, and count — not full listing payloads. */
export const LISTING_COLLAPSE_SELECT = {
  id: true,
  type: true,
  sourceId: true,
  district: true,
  estate: true,
  description: true,
  address: true,
  tags: true,
  saleableArea: true,
  grossArea: true,
  propertyRefNo: true,
  price: true,
  priceDisplay: true,
  pricePerSaleableSqft: true,
  pricePerGrossSqft: true,
  estateAge: true,
  title: true,
  postedAt: true,
  sourceUpdatedAt: true,
  fetchedAt: true,
  metadata: true,
} satisfies Prisma.PropertyListingSelect;

export type ListingCollapseRow = {
  id: string;
  type: string;
  sourceId: string;
  district: string;
  estate: string;
  description: string | null;
  address: string | null;
  tags: string;
  saleableArea: number | null;
  grossArea: number | null;
  propertyRefNo: string | null;
  price: number | null;
  priceDisplay: string;
  pricePerSaleableSqft: number | null;
  pricePerGrossSqft: number | null;
  estateAge: number | null;
  title: string;
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
  fetchedAt: Date;
  metadata: string;
};

function parseTagsJson(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export type ListingCollapseSlice = DuplicateListingSlice & {
  id: string;
  sourceId: string;
  district: string;
  description: string | null;
  address: string | null;
  tags: string[];
  price: number | null;
  priceDisplay: string;
  pricePerSaleableSqft: number | null;
  pricePerGrossSqft: number | null;
  estateAge: number | null;
  title: string;
  postedAt: Date | null;
  sourceUpdatedAt: Date | null;
  fetchedAt: Date;
  propertyRefNo: string | null;
  nearestMtrWalkMinutes: number | null;
  metadata: string;
};

function nearestMtrWalkFromMetadataJson(metadata: string): number | null {
  try {
    const meta = parseListingMetadata(metadata);
    if (meta.nearestMtrWalkMinutes != null) {
      const n = Number(meta.nearestMtrWalkMinutes);
      return Number.isFinite(n) ? n : null;
    }
    return nearestMtrWalkMinutesFromPois(meta.nearbyPois);
  } catch {
    return null;
  }
}

export function toCollapseSlice(row: ListingCollapseRow): ListingCollapseSlice {
  return {
    id: row.id,
    type: row.type,
    sourceId: row.sourceId,
    district: row.district,
    estate: row.estate,
    description: row.description,
    address: row.address,
    tags: parseTagsJson(row.tags),
    saleableArea: row.saleableArea,
    grossArea: row.grossArea,
    price: row.price,
    priceDisplay: row.priceDisplay,
    pricePerSaleableSqft: row.pricePerSaleableSqft,
    pricePerGrossSqft: row.pricePerGrossSqft,
    estateAge: row.estateAge,
    title: row.title,
    postedAt: row.postedAt,
    sourceUpdatedAt: row.sourceUpdatedAt,
    fetchedAt: row.fetchedAt,
    propertyRefNo: row.propertyRefNo?.trim() || null,
    nearestMtrWalkMinutes: nearestMtrWalkFromMetadataJson(row.metadata),
    metadata: row.metadata,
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
  return compareListingsForSort(a, b, sort);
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