import type { Prisma } from "@prisma/client";
import {
  getGroupForTag,
  H28_FLOOR_TAGS,
  H28_ORIENTATION_TAGS,
  type H28Sort,
} from "@/lib/h28-filter-vocabulary";
import {
  getDistrictsForRegion,
  isDistrictInRegion,
  regionMetadataContains,
} from "@/lib/hk-regions";
import { resolvePsfForAreaType, trustedGrossArea, trustedSaleableArea } from "@/lib/listing-psf";
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";
import type { ListingFilters } from "@/lib/listing-filters-shared";
import { UNKNOWN_DISTRICT } from "@/lib/district-inference";
import { getUnknownDistrictResolutionCache } from "@/lib/listing-unknown-district-cache";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import {
  titleImpliesMultipleRooms,
  titleImpliesStudio,
} from "@/lib/listing-rooms";
import { compareHouseasyUserSourceRank } from "@/lib/listing-user-source-rank";

const floorTagSet = new Set<string>(H28_FLOOR_TAGS);
const orientationTagSet = new Set<string>(H28_ORIENTATION_TAGS);

function tagContainsClause(tag: string): Prisma.PropertyListingWhereInput {
  if (floorTagSet.has(tag)) {
    return { floorLevel: { contains: tag } };
  }
  if (orientationTagSet.has(tag)) {
    return { orientation: tag };
  }
  return { tags: { contains: `"${tag}"` } };
}

function buildTagIncludeWhere(includeTags: string[]): Prisma.PropertyListingWhereInput[] {
  const byGroup = new Map<string, string[]>();
  for (const tag of includeTags) {
    const group = getGroupForTag(tag) ?? `tag:${tag}`;
    const list = byGroup.get(group) ?? [];
    list.push(tag);
    byGroup.set(group, list);
  }

  const clauses: Prisma.PropertyListingWhereInput[] = [];
  for (const tags of byGroup.values()) {
    if (tags.length === 1) {
      clauses.push(tagContainsClause(tags[0]));
    } else {
      clauses.push({ OR: tags.map(tagContainsClause) });
    }
  }
  return clauses;
}

function buildStudioWhere(): Prisma.PropertyListingWhereInput {
  return {
    AND: [
      {
        OR: [{ rooms: 0 }, { title: { contains: "開放式" } }, { title: { contains: "開則" } }],
      },
      {
        NOT: {
          OR: [
            { title: { contains: "一房" } },
            { title: { contains: "二房" } },
            { title: { contains: "兩房" } },
            { title: { contains: "三房" } },
            { title: { contains: "四房" } },
            { title: { contains: "五房" } },
            { title: { contains: "1房" } },
            { title: { contains: "2房" } },
            { title: { contains: "3房" } },
          ],
        },
      },
    ],
  };
}

function districtWhereForRegion(
  district: string,
  macroRegion: "香港島" | "九龍" | "新界" | "離島" | undefined,
  macroValid: boolean
): Prisma.PropertyListingWhereInput | "empty" | null {
  if (macroValid && macroRegion) {
    if (!isDistrictInRegion(district, macroRegion)) return "empty";
  }
  if (district === UNKNOWN_DISTRICT) {
    return { district: UNKNOWN_DISTRICT };
  }
  return null;
}

/** District filters that need read-time inference use {@link buildListingWhereWithInferred}. */
export function buildListingWhere(
  filters: ListingFilters,
  keywordIds?: string[] | null
): Prisma.PropertyListingWhereInput {
  const and: Prisma.PropertyListingWhereInput[] = [publicListingScopeWhere()];

  if (filters.type) and.push({ type: filters.type });
  if (filters.source) and.push({ sourceId: filters.source });
  if (filters.estate) {
    and.push({ estate: { contains: filters.estate } });
  }

  const macroRegion = filters.region as "香港島" | "九龍" | "新界" | "離島" | undefined;
  const macroValid =
    macroRegion && ["香港島", "九龍", "新界", "離島"].includes(macroRegion);

  if (filters.district) {
    const clause = districtWhereForRegion(
      filters.district,
      macroRegion,
      Boolean(macroValid)
    );
    if (clause === "empty") {
      and.push({ id: { in: [] } });
    } else if (clause) {
      and.push(clause);
    } else {
      and.push({ district: filters.district });
    }
  } else if (macroValid) {
    const regionDistricts = getDistrictsForRegion(macroRegion);
    and.push({
      OR: [
        {
          metadata: {
            contains: regionMetadataContains(macroRegion),
          },
        },
        { district: { in: regionDistricts } },
      ],
    });
  }

  if (filters.minPrice || filters.maxPrice) {
    and.push({
      price: {
        ...(filters.minPrice ? { gte: filters.minPrice } : {}),
        ...(filters.maxPrice ? { lte: filters.maxPrice } : {}),
      },
    });
  }

  const areaField = filters.areaType === "gross" ? "grossArea" : "saleableArea";
  if (filters.minArea || filters.maxArea) {
    and.push({
      [areaField]: {
        ...(filters.minArea ? { gte: filters.minArea } : {}),
        ...(filters.maxArea ? { lte: filters.maxArea } : {}),
      },
    } as Prisma.PropertyListingWhereInput);
  }

  if (filters.rooms?.length) {
    const roomClauses: Prisma.PropertyListingWhereInput[] = [];
    for (const room of filters.rooms) {
      if (room === "studio") {
        roomClauses.push(buildStudioWhere());
      } else if (room === "5+") {
        roomClauses.push({ rooms: { gte: 5 } });
      } else {
        const n = parseInt(room, 10);
        if (!Number.isNaN(n)) roomClauses.push({ rooms: n });
      }
    }
    if (roomClauses.length === 1) {
      and.push(roomClauses[0]);
    } else if (roomClauses.length > 1) {
      and.push({ OR: roomClauses });
    }
  } else if (filters.minRooms != null || filters.maxRooms != null) {
    and.push({
      rooms: {
        ...(filters.minRooms != null ? { gte: filters.minRooms } : {}),
        ...(filters.maxRooms != null ? { lte: filters.maxRooms } : {}),
      },
    });
  }

  if (filters.orientation) {
    and.push({ orientation: filters.orientation });
  }

  if (filters.floor) {
    and.push({ floorLevel: { contains: filters.floor } });
  }

  if (filters.schoolNet) {
    const net = filters.schoolNet.trim();
    and.push({
      OR: [{ tags: { contains: net } }, { metadata: { contains: net } }],
    });
  }

  if (filters.minAge != null || filters.maxAge != null) {
    const ageRange = {
      ...(filters.minAge != null ? { gte: filters.minAge } : {}),
      ...(filters.maxAge != null ? { lte: filters.maxAge } : {}),
    };
    and.push({
      OR: [{ estateAge: ageRange }, { estateAge: null }],
    });
  }

  if (keywordIds) {
    and.push({
      id: { in: keywordIds.length ? keywordIds : ["__keyword_no_match__"] },
    });
  }

  if (filters.includeTags?.length) {
    and.push(...buildTagIncludeWhere(filters.includeTags));
  }

  if (filters.excludeTags?.length) {
    for (const tag of filters.excludeTags) {
      and.push({ NOT: tagContainsClause(tag) });
    }
  }

  return { AND: and };
}

export async function buildListingWhereWithInferred(
  filters: ListingFilters,
  keywordIds?: string[] | null
): Promise<Prisma.PropertyListingWhereInput> {
  const district = filters.district;
  if (!district || district === UNKNOWN_DISTRICT) {
    return buildListingWhere(filters, keywordIds);
  }

  const base = buildListingWhere(
    { ...filters, district: undefined },
    keywordIds
  );
  const and = Array.isArray(base.AND)
    ? [...base.AND]
  : base.AND
      ? [base.AND]
      : [publicListingScopeWhere()];

  const macroRegion = filters.region as
    | "香港島"
    | "九龍"
    | "新界"
    | "離島"
    | undefined;
  const macroValid =
    macroRegion && ["香港島", "九龍", "新界", "離島"].includes(macroRegion);
  const regionCheck = districtWhereForRegion(
    district,
    macroRegion,
    Boolean(macroValid)
  );
  if (regionCheck === "empty") {
    and.push({ id: { in: [] } });
    return { AND: and };
  }

  const cache = await getUnknownDistrictResolutionCache();
  const inferredIds = cache.idsForDistrict(district);
  const districtClause: Prisma.PropertyListingWhereInput = inferredIds.length
    ? {
        OR: [
          { district },
          {
            AND: [
              { district: UNKNOWN_DISTRICT },
              { id: { in: inferredIds } },
            ],
          },
        ],
      }
    : { district };

  and.push(districtClause);
  return { AND: and };
}

export function buildListingOrderBy(
  sort: H28Sort = "latest"
): Prisma.PropertyListingOrderByWithRelationInput | Prisma.PropertyListingOrderByWithRelationInput[] {
  switch (sort) {
    case "price_asc":
      return [
        { price: { sort: "asc", nulls: "last" } },
        { postedAt: "desc" },
        { id: "desc" },
      ];
    case "price_desc":
      return [
        { price: { sort: "desc", nulls: "last" } },
        { postedAt: "desc" },
        { id: "desc" },
      ];
    case "area_saleable_asc":
      return { saleableArea: "asc" };
    case "area_saleable_desc":
      return { saleableArea: "desc" };
    case "area_gross_asc":
      return { grossArea: "asc" };
    case "area_gross_desc":
      return { grossArea: "desc" };
    case "psf_saleable_asc":
      return { pricePerSaleableSqft: "asc" };
    case "psf_saleable_desc":
      return { pricePerSaleableSqft: "desc" };
    case "psf_gross_asc":
      return { pricePerGrossSqft: "asc" };
    case "psf_gross_desc":
      return { pricePerGrossSqft: "desc" };
    case "latest":
    default:
      return [
        { postedAt: "desc" },
        { sourceUpdatedAt: "desc" },
        { fetchedAt: "desc" },
        { id: "desc" },
      ];
  }
}

export type ListingSortComparable = {
  sourceId?: string | null;
  price: number | null;
  priceDisplay: string;
  type: string;
  postedAt: Date | null;
  sourceUpdatedAt?: Date | null;
  fetchedAt?: Date;
  id: string;
  saleableArea?: number | null;
  grossArea?: number | null;
  pricePerSaleableSqft?: number | null;
  pricePerGrossSqft?: number | null;
};

function listingSortTimestamp(row: ListingSortComparable): number {
  return (
    row.postedAt?.getTime() ??
    row.sourceUpdatedAt?.getTime() ??
    row.fetchedAt?.getTime() ??
    0
  );
}

function compareNumericField(
  a: number | null | undefined,
  b: number | null | undefined,
  direction: "asc" | "desc"
): number {
  const aMissing = a == null;
  const bMissing = b == null;
  if (aMissing && bMissing) return 0;
  if (aMissing) return 1;
  if (bMissing) return -1;
  const diff = a - b;
  if (diff === 0) return 0;
  return direction === "asc" ? diff : -diff;
}

function recencyTieBreak(a: ListingSortComparable, b: ListingSortComparable): number {
  return listingSortTimestamp(b) - listingSortTimestamp(a) || b.id.localeCompare(a.id);
}

/** User listings break ties before synced sources; preserves primary sort order otherwise. */
function sourceAwareTieBreak(a: ListingSortComparable, b: ListingSortComparable): number {
  const bySource = compareHouseasyUserSourceRank(a, b);
  if (bySource !== 0) return bySource;
  return recencyTieBreak(a, b);
}

/** Sort compare used after collapse (price weak-values, psf, area, latest). */
export function compareListingsForSort(
  a: ListingSortComparable,
  b: ListingSortComparable,
  sort: H28Sort
): number {
  if (sort === "latest") {
    const bySource = compareHouseasyUserSourceRank(a, b);
    if (bySource !== 0) return bySource;
    return recencyTieBreak(a, b);
  }

  if (sort === "price_asc" || sort === "price_desc") {
    const weakA = isWeakOrPlaceholderPrice(a.type, a.price, a.priceDisplay);
    const weakB = isWeakOrPlaceholderPrice(b.type, b.price, b.priceDisplay);
    if (weakA !== weakB) return weakA ? 1 : -1;
    const byPrice = compareNumericField(
      a.price,
      b.price,
      sort === "price_asc" ? "asc" : "desc"
    );
    if (byPrice !== 0) return byPrice;
    return sourceAwareTieBreak(a, b);
  }

  if (sort === "area_saleable_asc" || sort === "area_saleable_desc") {
    const dir = sort === "area_saleable_asc" ? "asc" : "desc";
    const byArea = compareNumericField(
      trustedSaleableArea(a),
      trustedSaleableArea(b),
      dir
    );
    if (byArea !== 0) return byArea;
    return sourceAwareTieBreak(a, b);
  }

  if (sort === "area_gross_asc" || sort === "area_gross_desc") {
    const dir = sort === "area_gross_asc" ? "asc" : "desc";
    const byArea = compareNumericField(
      trustedGrossArea(a),
      trustedGrossArea(b),
      dir
    );
    if (byArea !== 0) return byArea;
    return sourceAwareTieBreak(a, b);
  }

  if (sort === "psf_saleable_asc" || sort === "psf_saleable_desc") {
    const dir = sort === "psf_saleable_asc" ? "asc" : "desc";
    const byPsf = compareNumericField(
      resolvePsfForAreaType(a, "saleable"),
      resolvePsfForAreaType(b, "saleable"),
      dir
    );
    if (byPsf !== 0) return byPsf;
    return sourceAwareTieBreak(a, b);
  }

  if (sort === "psf_gross_asc" || sort === "psf_gross_desc") {
    const dir = sort === "psf_gross_asc" ? "asc" : "desc";
    const byPsf = compareNumericField(
      resolvePsfForAreaType(a, "gross"),
      resolvePsfForAreaType(b, "gross"),
      dir
    );
    if (byPsf !== 0) return byPsf;
    return sourceAwareTieBreak(a, b);
  }

  return sourceAwareTieBreak(a, b);
}

export const CLIENT_SORTED_LISTING_SORTS: ReadonlySet<H28Sort> = new Set([
  "latest",
  "price_asc",
  "price_desc",
  "area_saleable_asc",
  "area_saleable_desc",
  "area_gross_asc",
  "area_gross_desc",
  "psf_saleable_asc",
  "psf_saleable_desc",
  "psf_gross_asc",
  "psf_gross_desc",
]);
