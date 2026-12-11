import {
  applyDistrictInference,
  inferDistrictAndEstate,
  isUnknownDistrict,
  isUnknownEstate,
} from "@/lib/district-inference";
import type { ListingMetadata } from "@/lib/listing-metadata";
import {
  listingTypeFromPriceDisplay,
  repairPriceFromDisplay,
} from "@/lib/listing-price";
import { refineListingTags } from "@/lib/listing-tag-refine";
import { parseRoomsFromListingText } from "@/lib/listing-rooms";
import { parsePriceToHkd } from "@/lib/normalize";

export interface ListingBackfillRow {
  id: string;
  type: string;
  title: string;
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
}

export interface ListingBackfillPatch {
  district?: string;
  estate?: string;
  type?: string;
  price?: number | null;
  rooms?: number | null;
  tags?: string;
  metadata?: string;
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
  row: ListingBackfillRow
): ListingBackfillPatch | null {
  const tags = parseJsonArray(row.tags);
  const metadata = parseJsonMeta(row.metadata);
  const patch: ListingBackfillPatch = {};
  let changed = false;

  const inferred = inferDistrictAndEstate({
    district: row.district,
    estate: row.estate,
    title: row.title,
    description: row.description,
    address: row.address,
    metadata,
    tags,
  });

  if (isUnknownDistrict(row.district) && inferred.district) {
    patch.district = inferred.district;
    changed = true;
  }

  if (isUnknownEstate(row.estate) && inferred.estate) {
    patch.estate = inferred.estate;
    changed = true;
  }

  const enrichedMeta = { ...metadata };
  if (inferred.region && !enrichedMeta.region) {
    enrichedMeta.region = inferred.region;
    patch.metadata = JSON.stringify(enrichedMeta);
    changed = true;
  } else if (patch.district && !enrichedMeta.region) {
    const applied = applyDistrictInference({
      district: patch.district,
      estate: patch.estate ?? row.estate,
      title: row.title,
      description: row.description,
      address: row.address,
      metadata: enrichedMeta,
      tags,
    });
    if (applied.metadata?.region) {
      patch.metadata = JSON.stringify(applied.metadata);
      changed = true;
    }
  }

  const typeFromDisplay = listingTypeFromPriceDisplay(row.priceDisplay);
  if (typeFromDisplay && typeFromDisplay !== row.type) {
    patch.type = typeFromDisplay;
    changed = true;
  }

  const effectiveType = patch.type ?? row.type;
  const repairedPrice = repairPriceFromDisplay(
    effectiveType,
    row.price,
    row.priceDisplay
  );
  if (repairedPrice !== row.price) {
    patch.price = repairedPrice;
    changed = true;
  } else {
    const reparsed = parsePriceToHkd(row.priceDisplay, effectiveType as "sale" | "rent");
    if (row.price == null && reparsed != null) {
      patch.price = reparsed;
      changed = true;
    }
  }

  const parsedRooms = parseRoomsFromListingText(
    `${row.title} ${row.description ?? ""}`
  );
  if (
    (row.rooms == null || row.rooms > 20) &&
    parsedRooms != null &&
    parsedRooms !== row.rooms
  ) {
    patch.rooms = parsedRooms;
    changed = true;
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