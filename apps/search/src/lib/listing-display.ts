import {
  parseGrossAreaFromText,
  parseRoomsFromText,
  parseSaleableAreaFromText,
} from "@/lib/normalize";
import { resolveEstateAge } from "@/lib/listing-estate-age";
import {
  hasContradictoryAreas,
  trustedGrossArea,
  trustedSaleableArea,
} from "@/lib/listing-psf";
import type { ListingMetadata } from "@/lib/listing-metadata";

export interface ListingSectionSource {
  title: string;
  description?: string | null;
  saleableArea?: number | null;
  grossArea?: number | null;
  rooms?: number | null;
  bathrooms?: number | null;
  orientation?: string | null;
  floorLevel?: string | null;
  estateAge?: number | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  metadata?: ListingMetadata;
}

export function getListingSections(listing: ListingSectionSource) {
  const fields = resolveListingFields(listing);
  const metadata = listing.metadata ?? {};

  const hasSpecs = Boolean(
    fields.saleableArea ||
      fields.grossArea ||
      fields.rooms ||
      listing.bathrooms ||
      listing.orientation ||
      listing.floorLevel ||
      listing.estateAge ||
      listing.address
  );

  const hasContact = Boolean(
    metadata.agentContact?.phone ||
      metadata.agentContact?.whatsappPhone ||
      metadata.agentContact?.whatsappText
  );

  const hasLocation = Boolean(
    (listing.latitude && listing.longitude) ||
      (metadata.nearbyPois && metadata.nearbyPois.length > 0) ||
      listing.address
  );

  const hasMarket = Boolean(
    metadata.estateProfile ||
      (metadata.schoolNets && metadata.schoolNets.length > 0)
  );

  return { hasSpecs, hasContact, hasLocation, hasMarket, fields };
}

export function isWeakEstateName(estate: string): boolean {
  const trimmed = estate.trim();
  if (!trimmed || trimmed === "未知屋苑") return true;
  if (/^\d+$/.test(trimmed)) return true;
  if (/^\d+\s*黃金$/.test(trimmed)) return true;
  return false;
}

export function extractEstateFromTitle(title: string): string | null {
  const locationMatch = title.match(/刊登\s+\S+\s+([^|]+?)\s*\|/);
  if (locationMatch?.[1]) return locationMatch[1].trim();

  const pipeMatch = title.match(/(?:^|\s)(\S+)\s+([^|]+?)\s*\|/);
  if (pipeMatch?.[2] && !/^\d+$/.test(pipeMatch[2].trim())) {
    return pipeMatch[2].trim();
  }

  return null;
}

export function getListingHeadline(estate: string, title: string): string {
  if (!isWeakEstateName(estate)) return estate;
  const fromTitle = extractEstateFromTitle(title);
  if (fromTitle) return fromTitle;
  return title.slice(0, 80).trim() || estate;
}

export function getListingSubtitle(estate: string, title: string): string {
  const unitMatch = title.match(/\|\s*([^實用]+?)(?:實用面積|$)/);
  if (unitMatch?.[1]) return unitMatch[1].trim();

  const locationMatch = title.match(/刊登\s+(\S+\s+[^|]+?\|[^實用]+)/);
  if (locationMatch?.[1]) return locationMatch[1].trim();

  if (!isWeakEstateName(estate) && title && title !== estate) return title;
  return title;
}

interface ListingFieldSource {
  title: string;
  description?: string | null;
  saleableArea?: number | null;
  grossArea?: number | null;
  rooms?: number | null;
}

export function resolveListingFields(listing: ListingFieldSource) {
  const text = `${listing.title} ${listing.description ?? ""}`;

  const rawSaleable =
    listing.saleableArea ?? parseSaleableAreaFromText(text) ?? null;
  const rawGross = listing.grossArea ?? parseGrossAreaFromText(text) ?? null;
  const psfInput = {
    type: "sale",
    price: null,
    saleableArea: rawSaleable,
    grossArea: rawGross,
  };

  return {
    saleableArea: trustedSaleableArea(psfInput) ?? rawSaleable,
    grossArea: trustedGrossArea(psfInput) ?? rawGross,
    rawSaleableArea: rawSaleable,
    rawGrossArea: rawGross,
    areasContradictory: hasContradictoryAreas(rawSaleable, rawGross),
    rooms: listing.rooms ?? parseRoomsFromText(text) ?? null,
  };
}

export function resolveListingEstateAge(listing: ListingSectionSource): number | null {
  return resolveEstateAge({
    estateAge: listing.estateAge,
    title: listing.title,
    description: listing.description,
  });
}
