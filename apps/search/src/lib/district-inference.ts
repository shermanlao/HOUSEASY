import { DISTRICT_TO_REGION, getRegionForDistrict } from "@/lib/hk-regions";
import { normalizeDistrict, normalizeEstate } from "@/lib/normalize";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { H28_SCHOOL_NET_PATTERN } from "@/lib/h28-filter-vocabulary";
import type { H28Region } from "@/lib/h28-filter-vocabulary";

export const UNKNOWN_DISTRICT = "未知地區";
export const UNKNOWN_ESTATE = "未知屋苑";

const DISTRICT_NAMES_LONGEST_FIRST = Object.keys(DISTRICT_TO_REGION).sort(
  (a, b) => b.length - a.length
);

/** English / romanised place names → canonical DB district (Traditional Chinese). */
const ENGLISH_DISTRICT_ALIASES: Record<string, string> = {
  "yuen long": "元朗",
  "tuen mun": "屯門",
  "sha tin": "沙田",
  "tai po": "大埔",
  "fanling": "粉嶺",
  "sheung shui": "上水",
  "tsuen wan": "荃灣",
  "kwai chung": "葵涌",
  "tsing yi": "青衣",
  "tseung kwan o": "將軍澳",
  "tung chung": "東涌",
  "discovery bay": "愉景灣",
  "mei foo": "美孚",
  "mei foo sun chuen": "美孚",
  "taikoo": "鰂魚涌",
  "taikoo shing": "太古城",
  "kennedy town": "堅尼地城",
  "central": "中環",
  "causeway bay": "銅鑼灣",
  "mong kok": "旺角",
  "tsim sha tsui": "尖沙咀",
  "kowloon bay": "九龍灣",
  "kwun tong": "觀塘",
};

export function isUnknownDistrict(district: string | null | undefined): boolean {
  const d = district?.trim();
  return !d || d === UNKNOWN_DISTRICT || d === "香港";
}

export function isUnknownEstate(estate: string | null | undefined): boolean {
  const e = estate?.trim();
  return !e || e === UNKNOWN_ESTATE;
}

function areaLabelToDistrict(areaLabel: string): string | undefined {
  const trimmed = areaLabel.trim();
  const withoutSuffix = trimmed.replace(/區$/, "");
  if (DISTRICT_TO_REGION[withoutSuffix]) return withoutSuffix;
  if (DISTRICT_TO_REGION[trimmed]) return trimmed;
  return findDistrictInText(withoutSuffix) ?? findDistrictInText(trimmed);
}

export function districtFromSchoolNetLabel(label: string): string | undefined {
  const match = label.match(/\d+校網\(([^)]+)\)/);
  if (!match) return undefined;
  return areaLabelToDistrict(match[1]);
}

export function findDistrictInText(text: string): string | undefined {
  if (!text) return undefined;
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (text.includes(name)) return name;
  }
  const lower = text.toLowerCase();
  for (const [alias, district] of Object.entries(ENGLISH_DISTRICT_ALIASES)) {
    if (lower.includes(alias)) return district;
  }
  return undefined;
}

export function inferRegionFromMetadata(
  metadata: ListingMetadata | undefined
): H28Region | undefined {
  const raw = metadata?.region;
  if (raw === "港島") return "香港島";
  if (raw && ["香港島", "九龍", "新界", "離島"].includes(raw)) {
    return raw as H28Region;
  }
  return undefined;
}

export interface DistrictInferenceInput {
  district?: string | null;
  estate?: string | null;
  title?: string | null;
  description?: string | null;
  address?: string | null;
  metadata?: ListingMetadata | null;
  tags?: string[] | null;
}

export interface DistrictInferenceResult {
  district?: string;
  estate?: string;
  region?: H28Region;
  source?: string;
}

/**
 * Infer missing or placeholder district / estate from school-net labels, metadata region, and text.
 * Never overwrites a known district or estate.
 */
export function inferDistrictAndEstate(
  input: DistrictInferenceInput
): DistrictInferenceResult {
  const result: DistrictInferenceResult = {};
  const meta = input.metadata ?? undefined;
  const tags = input.tags ?? [];
  const text = [input.title, input.description, input.address, input.estate]
    .filter(Boolean)
    .join(" ");

  if (isUnknownDistrict(input.district)) {
    for (const net of meta?.schoolNets ?? []) {
      const fromNet = net.label ? districtFromSchoolNetLabel(net.label) : undefined;
      if (fromNet) {
        result.district = normalizeDistrict(fromNet);
        result.source = "schoolNet";
        break;
      }
    }

    if (!result.district) {
      for (const tag of tags) {
        if (!/\d+校網/.test(tag)) continue;
        const fromTag = districtFromSchoolNetLabel(tag);
        if (fromTag) {
          result.district = normalizeDistrict(fromTag);
          result.source = "schoolNetTag";
          break;
        }
      }
    }

    if (!result.district) {
      const nets = text.match(H28_SCHOOL_NET_PATTERN);
      if (nets) {
        for (const net of nets) {
          const fromNet = districtFromSchoolNetLabel(net);
          if (fromNet) {
            result.district = normalizeDistrict(fromNet);
            result.source = "schoolNetText";
            break;
          }
        }
      }
    }

    if (!result.district) {
      const fromText = findDistrictInText(text);
      if (fromText) {
        result.district = normalizeDistrict(fromText);
        result.source = "text";
      }
    }

    if (!result.district) {
      const region = inferRegionFromMetadata(meta);
      if (region) {
        const summary = meta?.estateProfile?.summary ?? "";
        const fromSummary = findDistrictInText(summary);
        if (fromSummary) {
          result.district = normalizeDistrict(fromSummary);
          result.source = "estateSummary";
        }
      }
    }
  }

  if (isUnknownEstate(input.estate) && input.title) {
    const title = input.title.trim();
    const pipeParts = title.split("|").map((p) => p.trim());
    if (pipeParts.length >= 2) {
      const left = pipeParts[0];
      const segments = left.split(/\s+/).filter(Boolean);
      if (segments.length >= 2) {
        const maybeDistrict = segments[0];
        const maybeEstate = segments.slice(1).join(" ");
        if (
          isUnknownDistrict(input.district) &&
          result.district &&
          maybeDistrict === result.district
        ) {
          result.estate = normalizeEstate(maybeEstate);
        } else if (DISTRICT_TO_REGION[maybeDistrict] && maybeEstate.length >= 2) {
          if (!result.district && isUnknownDistrict(input.district)) {
            result.district = normalizeDistrict(maybeDistrict);
          }
          result.estate = normalizeEstate(maybeEstate);
          result.source = result.source ?? "title";
        }
      }
    }
  }

  const districtForRegion = result.district ?? input.district ?? undefined;
  if (districtForRegion && !isUnknownDistrict(districtForRegion)) {
    result.region = getRegionForDistrict(districtForRegion);
  } else {
    const fromMeta = inferRegionFromMetadata(meta);
    if (fromMeta) result.region = fromMeta;
  }

  return result;
}

export function applyDistrictInference<T extends DistrictInferenceInput>(
  listing: T
): T & { district: string; estate: string; metadata?: ListingMetadata } {
  const inferred = inferDistrictAndEstate(listing);
  const meta = { ...(listing.metadata ?? {}) } as ListingMetadata;
  const district = isUnknownDistrict(listing.district)
    ? inferred.district ?? listing.district ?? UNKNOWN_DISTRICT
    : listing.district!.trim();

  const estate = isUnknownEstate(listing.estate)
    ? inferred.estate ?? listing.estate ?? UNKNOWN_ESTATE
    : listing.estate!.trim();

  if (inferred.region && !meta.region) {
    meta.region = inferred.region;
  }

  return {
    ...listing,
    district: normalizeDistrict(district),
    estate: normalizeEstate(estate),
    metadata: meta,
  };
}