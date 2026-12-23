import type { Prisma } from "@prisma/client";
import { compareListingsForSort } from "@/lib/listing-filter-query";
import type { H28Sort } from "@/lib/h28-filter-vocabulary";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import { parseListingMetadata } from "@/lib/listing-metadata";
import { listingsCorroborateSameUnit } from "@/lib/listing-duplicate-corroboration";
import {
  getCrossEstateDuplicateBucketKey,
  getEstateScopedDuplicateKey,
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

function findCorroboratingIndex<T extends ListingCollapseSlice>(
  collapsed: T[],
  item: T,
  key: string,
  keyFn: (row: DuplicateListingSlice) => string | null
): number | null {
  for (let i = 0; i < collapsed.length; i++) {
    if (keyFn(collapsed[i]) !== key) continue;
    if (listingsCorroborateSameUnit(collapsed[i], item)) return i;
  }
  return null;
}

function collapseByDuplicateKey<T extends ListingCollapseSlice>(
  items: T[],
  keyFn: (row: DuplicateListingSlice) => string | null
): T[] {
  const collapsed: T[] = [];

  for (const item of items) {
    const key = keyFn(item);
    if (!key) {
      collapsed.push(item);
      continue;
    }
    const existingIdx = findCorroboratingIndex(collapsed, item, key, keyFn);
    if (existingIdx == null) {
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

function mergeCrossEstateDuplicateSlices<T extends ListingCollapseSlice>(
  items: T[]
): T[] {
  const crossGroups = new Map<string, T[]>();
  const standalone: T[] = [];

  for (const item of items) {
    const crossKey = getCrossEstateDuplicateBucketKey(item);
    if (!crossKey) {
      standalone.push(item);
      continue;
    }
    const group = crossGroups.get(crossKey) ?? [];
    group.push(item);
    crossGroups.set(crossKey, group);
  }

  const merged = [...standalone];
  for (const group of crossGroups.values()) {
    if (group.length === 1) {
      merged.push(group[0]);
      continue;
    }
    group.sort((a, b) => listingSortTime(b) - listingSortTime(a));
    const rep = group[0];
    merged.push(rep);
    for (const other of group.slice(1)) {
      if (!listingsCorroborateSameUnit(rep, other)) {
        merged.push(other);
      }
    }
  }

  return merged;
}

export function collapseDuplicateListingSlices<T extends ListingCollapseSlice>(
  items: T[]
): T[] {
  const byEstate = collapseByDuplicateKey(items, getEstateScopedDuplicateKey);
  return mergeCrossEstateDuplicateSlices(byEstate);
}

export function sortCollapseSlices<T extends ListingCollapseSlice>(
  items: T[],
  sort: H28Sort
): T[] {
  return [...items].sort((a, b) => compareListingsForCollapseSort(a, b, sort));
}