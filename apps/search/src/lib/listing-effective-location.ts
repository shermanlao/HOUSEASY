import {
  inferDistrictAndEstate,
  isUnknownDistrict,
  isUnknownEstate,
  UNKNOWN_DISTRICT,
  UNKNOWN_ESTATE,
  type DistrictInferenceInput,
} from "@/lib/district-inference";
import type { EstateDistrictIndex } from "@/lib/estate-district-index";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { normalizeDistrict, normalizeEstate } from "@/lib/normalize";

export interface EffectiveLocationInput {
  district: string;
  estate: string;
  title: string;
  description?: string | null;
  address?: string | null;
  metadata?: ListingMetadata | null;
  tags?: string[];
  estateDistrictIndex?: EstateDistrictIndex;
}

export interface EffectiveLocation {
  district: string;
  estate: string;
  region?: string;
  districtInferred: boolean;
  estateInferred: boolean;
  inferenceSource?: string;
}

function inferenceInput(
  input: EffectiveLocationInput
): DistrictInferenceInput {
  return {
    district: input.district,
    estate: input.estate,
    title: input.title,
    description: input.description,
    address: input.address,
    metadata: input.metadata ?? undefined,
    tags: input.tags ?? [],
    estateDistrictHints: input.estateDistrictIndex?.uniqueHints,
    ambiguousEstates: input.estateDistrictIndex?.ambiguousEstates,
  };
}

export function resolveEffectiveLocation(
  input: EffectiveLocationInput
): EffectiveLocation {
  const wasUnknownDistrict = isUnknownDistrict(input.district);
  const wasUnknownEstate = isUnknownEstate(input.estate);
  const inferred = inferDistrictAndEstate(inferenceInput(input));

  let district = input.district?.trim() || UNKNOWN_DISTRICT;
  let estate = input.estate?.trim() || UNKNOWN_ESTATE;
  let districtInferred = false;
  let estateInferred = false;

  if (wasUnknownDistrict && inferred.district && !inferred.regionOnly) {
    district = normalizeDistrict(inferred.district);
    districtInferred = true;
  } else if (!wasUnknownDistrict) {
    district = normalizeDistrict(district);
  }

  if (wasUnknownEstate && inferred.estate) {
    estate = normalizeEstate(inferred.estate);
    estateInferred = true;
  } else if (!wasUnknownEstate) {
    estate = normalizeEstate(estate);
  }

  const region =
    inferred.region ??
    (input.metadata?.region && !districtInferred ? input.metadata.region : undefined);

  return {
    district,
    estate,
    region,
    districtInferred,
    estateInferred,
    inferenceSource: inferred.source,
  };
}