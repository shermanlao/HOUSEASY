import type { NearbyPoi } from "@/lib/listing-metadata";

export const POI_CATEGORIES = ["交通", "商場", "餐飲", "學校", "銀行", "醫療"] as const;
export type PoiCategory = (typeof POI_CATEGORIES)[number];

/** Visible bucket for mis-synced names that are not medical and match no heuristic. */
export const OTHER_POI_CATEGORY = "其他配套" as const;
export type DisplayPoiCategory = PoiCategory | typeof OTHER_POI_CATEGORY;

export const POI_DISPLAY_CATEGORY_ORDER: readonly DisplayPoiCategory[] = [
  ...POI_CATEGORIES,
  OTHER_POI_CATEGORY,
];

const WALK_TIME_PATTERN = /([^,，]+?)\s+(\d+)\s*分鐘\s*步行/g;

const TRANSPORT_POI_NAME =
  /巴士站|小巴站|巴士總站|港鐵|地鐵|MTR|月台|鐵路|車站|Bus\s*Stop|Minibus|防火閘|隧道口/i;

const MEDICAL_POI_NAME =
  /醫院|診所|醫療中心|醫務所|牙科|護理|藥房|醫務|Hospital|Clinic|Health\s*Centre/i;

const BANK_POI_NAME =
  /銀行|Bank|滙豐|匯豐|恒生|中銀|渣打|東亞銀行|Citibank|ICBC|工銀|建行|ATM/i;

const SCHOOL_POI_NAME =
  /學校|小學|中學|幼稚園|書院|語文學習中心|College|School|Kindergarten|幼兒園|国际学校/i;

const FOOD_POI_NAME =
  /餐廳|食肆|酒樓|茶餐廳|冰室|快餐|食府|食堂|酒家|飯館|米線|拉麵|火鍋|壽司|燒肉|放題|天鵝堡|必勝客|譚仔|牛品|Tomato|Maki|Factory|Chicken|Italian|Chotto|Coffee|Cafe|咖啡|McDonald|麥當勞|Starbucks|大家樂|美心|肯德基|KFC|Pizza|漢堡|扒房|Bakery/i;

/** Shopping / commercial complexes common in 28Hse POI names. */
const MALL_POI_NAME =
  /商場|Mall|Plaza|廣場|天地|新都|新城|購物|街市|市場|商業中心|超級城|海之戀|如心|形點|K11|奧海城|新都城|時代廣|都會|食環薈|Whampoa\s*Plaza|圍方|圓方|海逸坊|麗城薈|Airside|Apm|APM|Square|Centre|Center|中心|坊|薈/i;

type NameRule = { category: PoiCategory; pattern: RegExp };

/** First match wins — more specific categories before broad mall keywords. */
const NAME_CATEGORY_RULES: NameRule[] = [
  { category: "交通", pattern: TRANSPORT_POI_NAME },
  { category: "銀行", pattern: BANK_POI_NAME },
  { category: "學校", pattern: SCHOOL_POI_NAME },
  { category: "醫療", pattern: MEDICAL_POI_NAME },
  { category: "餐飲", pattern: FOOD_POI_NAME },
  { category: "商場", pattern: MALL_POI_NAME },
];

/**
 * Infer 28Hse-style category from the place name (real source text; wrong bucket only).
 */
export function classifyNearbyPoiByName(name: string): PoiCategory | null {
  const trimmed = name.trim();
  if (!trimmed) return null;
  for (const rule of NAME_CATEGORY_RULES) {
    if (rule.pattern.test(trimmed)) return rule.category;
  }
  return null;
}

export function isMedicalPoiName(name: string): boolean {
  return MEDICAL_POI_NAME.test(name.trim());
}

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

export function normalizeNearbyPoiCategory(
  name: string,
  category: string,
): DisplayPoiCategory {
  const trimmed = name.trim();
  const fromName = classifyNearbyPoiByName(trimmed);
  if (fromName) return fromName;

  if (POI_CATEGORIES.includes(category as PoiCategory)) {
    const stored = category as PoiCategory;
    if (stored !== "醫療") return stored;
    if (isMedicalPoiName(trimmed)) return "醫療";
    return OTHER_POI_CATEGORY;
  }

  return OTHER_POI_CATEGORY;
}

/** Re-bucket stored metadata for listing detail (no resync). Never surfaces non-medical names under 醫療. */
export function nearbyPoisForDisplay(pois: NearbyPoi[]): NearbyPoi[] {
  return normalizeNearbyPois(pois);
}

export function normalizeNearbyPois(pois: NearbyPoi[]): NearbyPoi[] {
  return pois.map((poi) => ({
    ...poi,
    category: normalizeNearbyPoiCategory(poi.name, poi.category),
  }));
}

export function sortPoiCategories(categories: string[]): string[] {
  const rank = new Map(POI_DISPLAY_CATEGORY_ORDER.map((c, i) => [c, i]));
  return [...categories].sort(
    (a, b) => (rank.get(a as DisplayPoiCategory) ?? 99) - (rank.get(b as DisplayPoiCategory) ?? 99),
  );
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
      const name = match[1].trim();
      pois.push({
        category: normalizeNearbyPoiCategory(name, category),
        name,
        walkTime: `${match[2]} 分鐘`,
      });
    }
  }

  const normalized = nearbyPoisForDisplay(pois);
  return normalized.length ? normalized : undefined;
}