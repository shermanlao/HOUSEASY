import type { NearbyPoi } from "@/lib/listing-metadata";

const MTR_STATION_NAME =
  /港鐵|地鐵|MTR|港鐵站|地鐵站|鐵路站/i;

function walkMinutesFromPoi(poi: NearbyPoi): number | null {
  const raw = poi.walkTime?.trim();
  if (!raw) return null;
  const m = raw.match(/(\d+)/);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isNaN(n) ? null : n;
}

/**
 * Shortest 28Hse「X 分鐘步行」to a station name that looks like MTR/港鐵.
 * Source text only — not OSM routing from the unit.
 */
export function nearestMtrWalkMinutesFromPois(
  pois: NearbyPoi[] | null | undefined
): number | null {
  if (!pois?.length) return null;
  let best: number | null = null;
  for (const poi of pois) {
    if (!MTR_STATION_NAME.test(poi.name)) continue;
    const mins = walkMinutesFromPoi(poi);
    if (mins == null) continue;
    if (best == null || mins < best) best = mins;
  }
  return best;
}