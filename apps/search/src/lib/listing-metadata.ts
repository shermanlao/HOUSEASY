export interface AgentCompany {
  name?: string;
  address?: string;
  license?: string;
  url?: string;
}

export interface AgentContact {
  name?: string;
  license?: string;
  phone?: string;
  whatsappText?: string;
}

export interface SchoolNet {
  label: string;
  url?: string;
}

export interface EstateProfile {
  completionYear?: string;
  summary?: string;
  unitCount?: string;
  carparkCount?: string;
  blockCount?: string;
  developer?: string;
}

export interface NearbyPoi {
  category: string;
  name: string;
  walkTime?: string;
}

export interface ListingMetadata {
  propertyRefNo?: string;
  /** Set when district was filled by inference/backfill — excluded from estate histogram. */
  districtInferred?: boolean;
  region?: string;
  kitchenType?: string;
  cookingMode?: string;
  agentCompany?: AgentCompany;
  agentContact?: AgentContact;
  schoolNets?: SchoolNet[];
  estateProfile?: EstateProfile;
  nearbyPois?: NearbyPoi[];
  estateDetailUrl?: string;
}

export function parseListingMetadata(raw: string | null | undefined): ListingMetadata {
  if (!raw) return {};
  try {
    return JSON.parse(raw) as ListingMetadata;
  } catch {
    return {};
  }
}

/** Scraped / source-known districts may feed the estate→district index; inferred ones may not. */
export function propertyRefNoFromMetadata(raw: string | null | undefined): string | null {
  const ref = parseListingMetadata(raw).propertyRefNo?.trim();
  return ref || null;
}

export function listingDistrictTrustedForIndex(metadata?: string | null): boolean {
  if (!metadata) return true;
  return !metadata.includes('"districtInferred":true');
}

export function parseListingTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
