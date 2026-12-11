import { H28_REGIONS, type H28Region } from "@/lib/h28-filter-vocabulary";

/** Map sub-district labels (as stored in DB) to 28Hse macro regions */
export const DISTRICT_TO_REGION: Record<string, H28Region> = {
  // 香港島
  中環: "香港島",
  上環: "香港島",
  西營盤: "香港島",
  石塘咀: "香港島",
  堅尼地城: "香港島",
  金鐘: "香港島",
  灣仔: "香港島",
  銅鑼灣: "香港島",
  跑馬地: "香港島",
  天后: "香港島",
  大坑: "香港島",
  北角: "香港島",
  炮台山: "香港島",
  鰂魚涌: "香港島",
  太古城: "香港島",
  西灣河: "香港島",
  筲箕灣: "香港島",
  杏花邨: "香港島",
  柴灣: "香港島",
  小西灣: "香港島",
  石澳: "香港島",
  香港仔: "香港島",
  鴨脷洲: "香港島",
  黃竹坑: "香港島",
  淺水灣: "香港島",
  赤柱: "香港島",
  南區: "香港島",
  薄扶林: "香港島",
  壽臣山: "香港島",
  海怡半島: "香港島",
  港島: "香港島",

  // 九龍
  尖沙咀: "九龍",
  佐敦: "九龍",
  油麻地: "九龍",
  旺角: "九龍",
  太子: "九龍",
  大角咀: "九龍",
  奧運: "九龍",
  九龍站: "九龍",
  美孚: "九龍",
  荔枝角: "九龍",
  長沙灣: "九龍",
  深水埗: "九龍",
  石硤尾: "九龍",
  南昌: "九龍",
  又一村: "九龍",
  何文田: "九龍",
  九龍塘: "九龍",
  紅磡: "九龍",
  黃埔: "九龍",
  土瓜灣: "九龍",
  九龍城: "九龍",
  啟德: "九龍",
  新蒲崗: "九龍",
  黃大仙: "九龍",
  鑽石山: "九龍",
  樂富: "九龍",
  牛池灣: "九龍",
  九龍灣: "九龍",
  觀塘: "九龍",
  牛頭角: "九龍",
  油塘: "九龍",
  藍田: "九龍",
  九龍: "九龍",

  // 新界
  沙田: "新界",
  大圍: "新界",
  火炭: "新界",
  馬鞍山: "新界",
  大埔: "新界",
  太和: "新界",
  白石角: "新界",
  元朗: "新界",
  洪水橋: "新界",
  天水圍: "新界",
  屯門: "新界",
  "屯門(青山公路)": "新界",
  荃灣: "新界",
  大窩口: "新界",
  深井: "新界",
  葵涌: "新界",
  葵芳: "新界",
  青衣: "新界",
  上水: "新界",
  粉嶺: "新界",
  沙頭角: "新界",
  將軍澳: "新界",
  坑口: "新界",
  寶琳: "新界",
  調景嶺: "新界",
  康城: "新界",
  西貢: "新界",
  清水灣: "新界",
  新界東: "新界",
  新界西: "新界",
  新界: "新界",

  // 離島
  東涌: "離島",
  愉景灣: "離島",
  馬灣: "離島",
  長洲: "離島",
  南丫島: "離島",
  坪洲: "離島",
  大澳: "離島",
  南大嶼山: "離島",
  離島: "離島",
};

export function getRegionForDistrict(district: string): H28Region | undefined {
  if (DISTRICT_TO_REGION[district]) return DISTRICT_TO_REGION[district];
  for (const [key, region] of Object.entries(DISTRICT_TO_REGION)) {
    if (district.includes(key) || key.includes(district)) return region;
  }
  return undefined;
}

export function getDistrictsForRegion(region: H28Region): string[] {
  return Object.entries(DISTRICT_TO_REGION)
    .filter(([, r]) => r === region)
    .map(([d]) => d);
}

export function isDistrictInRegion(
  district: string,
  region: H28Region
): boolean {
  return getRegionForDistrict(district) === region;
}

/** Restrict DB district labels to those mapped to `region`; no region = full list. */
export function filterDistrictOptionsByRegion(
  districtOptions: string[],
  region?: string
): string[] {
  if (!region || !(H28_REGIONS as readonly string[]).includes(region)) {
    return districtOptions;
  }
  const macro = region as H28Region;
  return districtOptions.filter((d) => isDistrictInRegion(d, macro));
}

export function regionMetadataContains(region: H28Region): string {
  return `"region":"${region}"`;
}

const CANONICAL_DISTRICTS = Object.keys(DISTRICT_TO_REGION);

/** 放盤表單與 API 驗證用的地區清單（與篩選一致，並合併資料庫現有標籤） */
export function getPostingDistrictOptions(extraFromDb: string[] = []): string[] {
  const set = new Set(CANONICAL_DISTRICTS);
  for (const d of extraFromDb) {
    const trimmed = d?.trim();
    if (trimmed) set.add(trimmed);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "zh-HK"));
}

export function isAllowedPostingDistrict(
  district: string,
  allowedOptions: string[]
): boolean {
  const trimmed = district.trim();
  if (!trimmed) return false;
  if (allowedOptions.includes(trimmed)) return true;
  return Boolean(getRegionForDistrict(trimmed));
}
