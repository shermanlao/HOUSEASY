import type { Prisma } from "@prisma/client";
import {
  getGroupForTag,
  type H28Sort,
} from "@/lib/h28-filter-vocabulary";
import {
  getDistrictsForRegion,
  regionMetadataContains,
} from "@/lib/hk-regions";
import type { ListingFilters } from "@/lib/listing-filters-shared";

function tagContainsClause(tag: string): Prisma.PropertyListingWhereInput {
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

export function buildListingWhere(filters: ListingFilters): Prisma.PropertyListingWhereInput {
  const and: Prisma.PropertyListingWhereInput[] = [];

  if (filters.type) and.push({ type: filters.type });
  if (filters.source) and.push({ sourceId: filters.source });
  if (filters.estate) and.push({ estate: { contains: filters.estate } });

  if (filters.district) {
    and.push({ district: filters.district });
  } else if (filters.region) {
    const regionDistricts = getDistrictsForRegion(
      filters.region as "香港島" | "九龍" | "新界" | "離島"
    );
    and.push({
      OR: [
        {
          metadata: {
            contains: regionMetadataContains(
              filters.region as "香港島" | "九龍" | "新界" | "離島"
            ),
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
        roomClauses.push({ OR: [{ rooms: 0 }, { rooms: null }] });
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

  if (filters.minAge != null || filters.maxAge != null) {
    and.push({
      estateAge: {
        ...(filters.minAge != null ? { gte: filters.minAge } : {}),
        ...(filters.maxAge != null ? { lte: filters.maxAge } : {}),
      },
    });
  }

  if (filters.q) {
    and.push({
      OR: [
        { title: { contains: filters.q } },
        { estate: { contains: filters.q } },
        { description: { contains: filters.q } },
      ],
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

  return and.length ? { AND: and } : {};
}

export function buildListingOrderBy(
  sort: H28Sort = "latest"
): Prisma.PropertyListingOrderByWithRelationInput | Prisma.PropertyListingOrderByWithRelationInput[] {
  switch (sort) {
    case "price_asc":
      return { price: "asc" };
    case "price_desc":
      return { price: "desc" };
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
      // 28Hse「最新放盤」：按刊登時間，非 sync 抓取時間
      return [
        { postedAt: "desc" },
        { sourceUpdatedAt: "desc" },
        { fetchedAt: "desc" },
        { id: "desc" },
      ];
  }
}
