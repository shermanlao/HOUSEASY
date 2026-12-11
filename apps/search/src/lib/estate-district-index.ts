import { isUnknownDistrict, isUnknownEstate } from "@/lib/district-inference";
import { listingDistrictTrustedForIndex } from "@/lib/listing-metadata";

/** Estate labels too generic to infer a sub-district. */
export const GENERIC_ESTATE_LABELS = new Set([
  "村屋",
  "唐樓",
  "住宅",
  "獨立屋",
  "洋房",
  "單幢式大廈",
  "未知屋苑",
]);

export interface EstateDistrictIndex {
  uniqueHints: ReadonlyMap<string, string>;
  ambiguousEstates: ReadonlySet<string>;
}

export function buildEstateDistrictIndex(
  rows: { estate: string; district: string; metadata?: string | null }[]
): EstateDistrictIndex {
  const tally = new Map<string, Map<string, number>>();

  for (const row of rows) {
    if (isUnknownEstate(row.estate) || isUnknownDistrict(row.district)) continue;
    if (!listingDistrictTrustedForIndex(row.metadata)) continue;
    const estate = row.estate.trim();
    if (GENERIC_ESTATE_LABELS.has(estate)) continue;
    const inner = tally.get(estate) ?? new Map<string, number>();
    inner.set(row.district, (inner.get(row.district) ?? 0) + 1);
    tally.set(estate, inner);
  }

  const uniqueHints = new Map<string, string>();
  const ambiguousEstates = new Set<string>();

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
    if (counts.size > 1 && secondN >= 2) {
      ambiguousEstates.add(estate);
      continue;
    }
    if (best && bestN >= 2 && bestN > secondN) {
      uniqueHints.set(estate, best);
    }
  }

  return { uniqueHints, ambiguousEstates };
}

/** @deprecated Use buildEstateDistrictIndex */
export function buildEstateDistrictHints(
  rows: { estate: string; district: string; metadata?: string | null }[]
): ReadonlyMap<string, string> {
  return buildEstateDistrictIndex(rows).uniqueHints;
}