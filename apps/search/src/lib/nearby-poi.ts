import type { NearbyPoi } from "@/lib/listing-metadata";

const POI_CATEGORIES = ["交通", "商場", "餐飲", "學校", "銀行", "醫療"] as const;
const WALK_TIME_PATTERN = /([^,，]+?)\s+(\d+)\s*分鐘\s*步行/g;

/** Transport facilities mis-tagged as 醫療 when body text contains an early unrelated「醫療」heading. */
const TRANSPORT_POI_NAME =
  /巴士站|小巴站|巴士總站|港鐵|地鐵|MTR|月台|鐵路|站\s*$|車站|Bus\s*Stop|Minibus/i;

const MEDICAL_POI_NAME =
  /醫院|診所|醫療中心|醫務所|牙科|護理|藥房|Hospital|Clinic|Health\s*Centre/i;

/**
 * Slice the flat detail-page text to the 28Hse「附近配套」block (skips stray「醫療」in nav/filter copy).
 */
export function extractNearbyPoiSection(bodyText: string): string {
  const walkProbe = /\d+\s*分鐘\s*步行/;
  let lastBlockStart = -1;

  let searchFrom = 0;
  while (searchFrom < bodyText.length) {
    const idx = bodyText.indexOf("交通", searchFrom);
    if (idx === -1) break;
    const chunk = bodyText.slice(idx, idx + 2800);
    if (
      walkProbe.test(chunk) &&
      chunk.includes("商場") &&
      (chunk.includes("銀行") || chunk.includes("醫療"))
    ) {
      lastBlockStart = idx;
    }
    searchFrom = idx + 2;
  }

  if (lastBlockStart >= 0) {
    const chunk = bodyText.slice(lastBlockStart);
    const endMatch = chunk.search(
      /(?:屋苑簡介|校網資料|物業編號\s*:|同區成交|立即查詢|放盤簡介|刊登:|瀏覽人次)/
    );
    return endMatch > 0 ? chunk.slice(0, endMatch) : chunk.slice(0, 4000);
  }

  return bodyText;
}

export function normalizeNearbyPoiCategory(name: string, category: string): string {
  const trimmed = name.trim();
  if (TRANSPORT_POI_NAME.test(trimmed)) return "交通";
  if (MEDICAL_POI_NAME.test(trimmed)) return "醫療";
  return category;
}

export function normalizeNearbyPois(pois: NearbyPoi[]): NearbyPoi[] {
  return pois.map((poi) => ({
    ...poi,
    category: normalizeNearbyPoiCategory(poi.name, poi.category),
  }));
}

export function parseNearbyPoisFromText(bodyText: string): NearbyPoi[] | undefined {
  const section = extractNearbyPoiSection(bodyText);
  const pois: NearbyPoi[] = [];

  for (const category of POI_CATEGORIES) {
    const block = section.match(
      new RegExp(
        `${category}\\s+([\\s\\S]*?)(?=(?:交通|商場|餐飲|學校|銀行|醫療|沒有資料|$))`
      )
    );
    if (!block?.[1] || block[1].includes("沒有資料")) continue;

    const items = block[1].match(WALK_TIME_PATTERN);
    if (!items) continue;

    for (const item of items) {
      const match = item.match(/(.+?)\s+(\d+)\s*分鐘\s*步行/);
      if (!match) continue;
      pois.push({
        category: normalizeNearbyPoiCategory(match[1].trim(), category),
        name: match[1].trim(),
        walkTime: `${match[2]} 分鐘`,
      });
    }
  }

  const normalized = normalizeNearbyPois(pois);
  return normalized.length ? normalized : undefined;
}