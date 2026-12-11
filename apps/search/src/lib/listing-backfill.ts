import {
  inferDistrictAndEstate,
  isUnknownDistrict,
  isUnknownEstate,
} from "@/lib/district-inference";
import type { EstateDistrictIndex } from "@/lib/estate-district-index";
import { getRegionForDistrict } from "@/lib/hk-regions";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { repairPriceFromDisplay } from "@/lib/listing-price";
import { refineListingTags } from "@/lib/listing-tag-refine";
import {
  parseRoomsFromListingText,
  titleImpliesStudio,
} from "@/lib/listing-rooms";
import { propertyRefNoFromMetadata } from "@/lib/listing-metadata";
import { parsePriceToHkd } from "@/lib/normalize";

export interface ListingBackfillRow {
  id: string;
  type: string;
  title: string;
  propertyRefNo?: string | null;
  description: string | null;
  address: string | null;
  district: string;
  estate: string;
  price: number | null;
  priceDisplay: string;
  rooms: number | null;
  orientation: string | null;
  floorLevel: string | null;
  tags: string;
  metadata: string;
  detailUrl?: string;
}

export interface ListingBackfillPatch {
  district?: string;
  estate?: string;
  propertyRefNo?: string | null;
  price?: number | null;
  rooms?: number | null;
  tags?: string;
  metadata?: string;
}

export interface ListingBackfillOptions {
  districtOnly?: boolean;
  estateDistrictIndex?: EstateDistrictIndex;
}

function parseJsonArray(raw: string): string[] {
  try {
    return JSON.parse(raw || "[]") as string[];
  } catch {
    return [];
  }
}

function parseJsonMeta(raw: string): ListingMetadata {
  try {
    return JSON.parse(raw || "{}") as ListingMetadata;
  } catch {
    return {};
  }
}

export function computeListingBackfillPatch(
  row: ListingBackfillRow,
  options: ListingBackfillOptions = {}
): ListingBackfillPatch | null {
  const tags = parseJsonArray(row.tags);
  const metadata = parseJsonMeta(row.metadata);
  const patch: ListingBackfillPatch = {};
  let changed = false;

  const index = options.estateDistrictIndex;

  const inferred = inferDistrictAndEstate({
    district: row.district,
    estate: row.estate,
    title: row.title,
    description: row.description,
    address: row.address,
    metadata,
    tags,
    estateDistrictHints: index?.uniqueHints,
    ambiguousEstates: index?.ambiguousEstates,
  });

  const enrichedMeta = { ...metadata };

  if (isUnknownDistrict(row.district) && inferred.district && !inferred.regionOnly) {
    patch.district = inferred.district;
    enrichedMeta.districtInferred = true;
    patch.metadata = JSON.stringify(enrichedMeta);
    changed = true;
  }

  if (!options.districtOnly) {
    if (isUnknownEstate(row.estate) && inferred.estate) {
      patch.estate = inferred.estate;
      changed = true;
    }
  }

  const districtForRegion =
    patch.district ??
    (!isUnknownDistrict(row.district) ? row.district : undefined);
  if (districtForRegion) {
    const region = getRegionForDistrict(districtForRegion);
    if (region && enrichedMeta.region !== region) {
      enrichedMeta.region = region;
      patch.metadata = JSON.stringify(enrichedMeta);
      changed = true;
    }
  } else if (inferred.region && (!enrichedMeta.region || enrichedMeta.region !== inferred.region)) {
    enrichedMeta.region = inferred.region;
    patch.metadata = JSON.stringify(enrichedMeta);
    changed = true;
  }

  if (!row.propertyRefNo?.trim()) {
    const ref = propertyRefNoFromMetadata(row.metadata);
    if (ref) {
      patch.propertyRefNo = ref;
      changed = true;
    }
  }

  if (options.districtOnly) {
    return changed ? patch : null;
  }

  const repairedPrice = repairPriceFromDisplay(
    row.type,
    row.price,
    row.priceDisplay,
    row.title
  );
  if (repairedPrice !== row.price) {
    patch.price = repairedPrice;
    changed = true;
  } else if (row.price == null) {
    const reparsed = parsePriceToHkd(row.priceDisplay, row.type as "sale" | "rent");
    if (reparsed != null) {
      patch.price = reparsed;
      changed = true;
    }
  }

  const roomText = titleImpliesStudio(row.title)
    ? row.title
    : `${row.title} ${row.description ?? ""}`;
  const parsedRooms = parseRoomsFromListingText(roomText);
  if (
    (row.rooms == null || row.rooms > 20) &&
    parsedRooms != null &&
    parsedRooms !== row.rooms
  ) {
    if (!(titleImpliesStudio(row.title) && parsedRooms >= 1)) {
      patch.rooms = parsedRooms;
      changed = true;
    }
  }

  const refinedTags = refineListingTags({
    tags,
    orientation: row.orientation,
    floorLevel: row.floorLevel,
  });
  if (JSON.stringify(refinedTags) !== JSON.stringify(tags)) {
    patch.tags = JSON.stringify(refinedTags);
    changed = true;
  }

  return changed ? patch : null;
}