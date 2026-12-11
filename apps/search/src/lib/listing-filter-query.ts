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
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";
import type { ListingFilters } from "@/lib/listing-filters-shared";
import { publicListingScopeWhere } from "@/lib/listing-public-scope";
import {
  titleImpliesMultipleRooms,
  titleImpliesStudio,
} from "@/lib/listing-rooms";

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

  if (filters.district && macroValid) {
    if (isDistrictInRegion(filters.district, macroRegion)) {
      and.push({ district: filters.district });
    } else {
      and.push({ id: { in: [] } });
    }
  } else if (filters.district) {
    and.push({ district: filters.district });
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
    and.push({
      estateAge: {
        ...(filters.minAge != null ? { gte: filters.minAge } : {}),
        ...(filters.maxAge != null ? { lte: filters.maxAge } : {}),
      },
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

/** Client-side tie-break for weak placeholder prices when DB nulls ordering is insufficient. */
export function compareListingsForSort(
  a: {
    price: number | null;
    priceDisplay: string;
    type: string;
    postedAt: Date | null;
    id: string;
  },
  b: {
    price: number | null;
    priceDisplay: string;
    type: string;
    postedAt: Date | null;
    id: string;
  },
  sort: H28Sort
): number {
  if (sort !== "price_asc" && sort !== "price_desc") return 0;
  const weakA = isWeakOrPlaceholderPrice(a.type, a.price, a.priceDisplay);
  const weakB = isWeakOrPlaceholderPrice(b.type, b.price, b.priceDisplay);
  if (weakA !== weakB) return weakA ? 1 : -1;
  if (a.price == null && b.price == null) return 0;
  if (a.price == null) return 1;
  if (b.price == null) return -1;
  if (sort === "price_asc") return a.price - b.price;
  return b.price - a.price;
}
