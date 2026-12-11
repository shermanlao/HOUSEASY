import { DISTRICT_TO_REGION, getRegionForDistrict } from "@/lib/hk-regions";
import { normalizeDistrict, normalizeEstate } from "@/lib/normalize";
import type { ListingMetadata } from "@/lib/listing-metadata";
import { H28_SCHOOL_NET_PATTERN } from "@/lib/h28-filter-vocabulary";
import type { H28Region } from "@/lib/h28-filter-vocabulary";
import {
  matchDistrictCandidatesInText,
  schoolNetNumber,
  containsDistrictToken,
  SCHOOL_NET_CANDIDATES,
} from "@/lib/school-net-districts";

export const UNKNOWN_DISTRICT = "未知地區";
export const UNKNOWN_ESTATE = "未知屋苑";

const DISTRICT_NAMES_LONGEST_FIRST = Object.keys(DISTRICT_TO_REGION).sort(
  (a, b) => b.length - a.length
);

const ENGLISH_DISTRICT_ALIASES: Record<string, string> = {
  "yuen long": "元朗",
  "tuen mun": "屯門",
  "sha tin": "沙田",
  "tai po": "大埔",
  "tsing yi": "青衣",
  "tseung kwan o": "將軍澳",
  "tung chung": "東涌",
  "kennedy town": "堅尼地城",
};

export function isUnknownDistrict(district: string | null | undefined): boolean {
  const d = district?.trim();
  return !d || d === UNKNOWN_DISTRICT || d === "香港";
}

export function isUnknownEstate(estate: string | null | undefined): boolean {
  const e = estate?.trim();
  return !e || e === UNKNOWN_ESTATE;
}

export type EstateDistrictHints = ReadonlyMap<string, string>;

export function buildEstateDistrictHints(
  rows: { estate: string; district: string }[]
): EstateDistrictHints {
  const tally = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (isUnknownEstate(row.estate) || isUnknownDistrict(row.district)) continue;
    const estate = row.estate.trim();
    const inner = tally.get(estate) ?? new Map<string, number>();
    inner.set(row.district, (inner.get(row.district) ?? 0) + 1);
    tally.set(estate, inner);
  }

  const hints = new Map<string, string>();
  for (const [estate, counts] of tally) {
    let best = "";
    let bestN = 0;
    let secondN = 0;
    for (const [district, n] of counts) {
      if (n > bestN) {
        secondN = bestN;
        bestN = n;
        best = district;
      } else if (n > secondN) {
        secondN = n;
      }
    }
    if (best && bestN >= 3 && bestN > secondN) {
      hints.set(estate, best);
    }
  }
  return hints;
}

export function findDistrictInBoundedText(text: string): string | undefined {
  if (!text) return undefined;
  for (const name of DISTRICT_NAMES_LONGEST_FIRST) {
    if (containsDistrictToken(text, name)) return name;
  }
  const lower = text.toLowerCase();
  for (const [alias, district] of Object.entries(ENGLISH_DISTRICT_ALIASES)) {
    if (lower.includes(alias)) return district;
  }
  return undefined;
}

export function districtFromSchoolNetLabel(
  label: string,
  contextText: string
): string | undefined {
  const num = schoolNetNumber(label);
  if (!num) return undefined;
  const candidates = SCHOOL_NET_CANDIDATES[num];
  if (!candidates?.length) return undefined;
  const hits = matchDistrictCandidatesInText(candidates, contextText);
  if (hits.length === 1) return hits[0];
  if (hits.length > 1) return hits.sort((a, b) => b.length - a.length)[0];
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
  estateDistrictHints?: EstateDistrictHints;
}

export interface DistrictInferenceResult {
  district?: string;
  estate?: string;
  region?: H28Region;
  source?: string;
}

function titleLeadingDistrict(title: string): string | undefined {
  const head = title.split("|")[0]?.trim() ?? title.trim();
  const first = head.split(/\s+/)[0]?.trim();
  if (first && DISTRICT_TO_REGION[first]) return first;
  return findDistrictInBoundedText(head);
}

export function inferDistrictAndEstate(
  input: DistrictInferenceInput
): DistrictInferenceResult {
  const result: DistrictInferenceResult = {};
  const meta = input.metadata ?? undefined;
  const tags = input.tags ?? [];
  const title = input.title?.trim() ?? "";
  const address = input.address?.trim() ?? "";
  const estateRaw = input.estate?.trim() ?? "";

  const contextForNet = [address, title.split("|")[0], estateRaw].filter(Boolean).join(" ");

  if (isUnknownDistrict(input.district)) {
    if (!isUnknownEstate(estateRaw) && input.estateDistrictHints?.has(estateRaw)) {
      result.district = input.estateDistrictHints.get(estateRaw);
      result.source = "estateHistogram";
    }

    if (!result.district && address) {
      const fromAddr = findDistrictInBoundedText(address);
      if (fromAddr) {
        result.district = fromAddr;
        result.source = "address";
      }
    }

    if (!result.district && title) {
      const fromTitle = titleLeadingDistrict(title);
      if (fromTitle) {
        result.district = fromTitle;
        result.source = "title";
      }
    }

    if (!result.district) {
      for (const net of meta?.schoolNets ?? []) {
        if (!net.label) continue;
        const fromNet = districtFromSchoolNetLabel(net.label, contextForNet);
        if (fromNet) {
          result.district = fromNet;
          result.source = "schoolNet";
          break;
        }
      }
    }

    if (!result.district) {
      for (const tag of tags) {
        if (!/\d+校網/.test(tag)) continue;
        const fromTag = districtFromSchoolNetLabel(tag, contextForNet);
        if (fromTag) {
          result.district = fromTag;
          result.source = "schoolNetTag";
          break;
        }
      }
    }

    if (!result.district) {
      const nets = contextForNet.match(H28_SCHOOL_NET_PATTERN) ?? [];
      for (const net of nets) {
        const fromNet = districtFromSchoolNetLabel(net, contextForNet);
        if (fromNet) {
          result.district = fromNet;
          result.source = "schoolNetText";
          break;
        }
      }
    }
  }

  if (isUnknownEstate(input.estate) && title) {
    const pipeParts = title.split("|").map((p) => p.trim());
    if (pipeParts.length >= 2) {
      const left = pipeParts[0];
      const segments = left.split(/\s+/).filter(Boolean);
      if (segments.length >= 2) {
        const maybeDistrict = segments[0];
        const maybeEstate = segments.slice(1).join(" ");
        if (DISTRICT_TO_REGION[maybeDistrict] && maybeEstate.length >= 2) {
          if (!result.district && isUnknownDistrict(input.district)) {
            result.district = maybeDistrict;
          }
          result.estate = normalizeEstate(maybeEstate);
          result.source = result.source ?? "titlePipe";
        }
      }
    }
  }

  if (result.district) {
    result.district = normalizeDistrict(result.district);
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

/** Hide known district and measure inference accuracy (dry-run QA). */
export function evaluateDistrictInferenceAccuracy(
  rows: (DistrictInferenceInput & { district: string })[],
  estateDistrictHints?: EstateDistrictHints
): {
  evaluated: number;
  correct: number;
  accuracy: number;
  samples: { expected: string; inferred?: string; title?: string | null }[];
} {
  let correct = 0;
  let evaluated = 0;
  const samples: { expected: string; inferred?: string; title?: string | null }[] = [];

  for (const row of rows) {
    if (isUnknownDistrict(row.district)) continue;
    evaluated += 1;
    const inferred = inferDistrictAndEstate({
      ...row,
      district: UNKNOWN_DISTRICT,
      estateDistrictHints,
    });
    const ok = inferred.district === row.district;
    if (ok) correct += 1;
    if (samples.length < 15 && !ok) {
      samples.push({
        expected: row.district,
        inferred: inferred.district,
        title: row.title,
      });
    }
  }

  return {
    evaluated,
    correct,
    accuracy: evaluated ? correct / evaluated : 0,
    samples,
  };
}