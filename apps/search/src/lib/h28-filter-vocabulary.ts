export type FilterGroupId =
  | "category"
  | "views"
  | "decoration"
  | "parking"
  | "features"
  | "orientation"
  | "listingType"
  | "estateAge"
  | "floor"
  | "kitchen"
  | "cooking"
  | "developer"
  | "extras"
  | "schoolNet"
  | "university"
  | "district";

export interface FilterGroup {
  id: FilterGroupId;
  label: string;
  options: string[];
  /** Whether tri-state include/exclude chips apply */
  triState: boolean;
}

export const H28_REGIONS = ["香港島", "九龍", "新界", "離島"] as const;
export type H28Region = (typeof H28_REGIONS)[number];

export const H28_PRICE_PRESETS = [
  { label: "不限", min: undefined, max: undefined },
  { label: "200萬以下", min: undefined, max: 2_000_000 },
  { label: "200萬-400萬", min: 2_000_000, max: 4_000_000 },
  { label: "400萬-800萬", min: 4_000_000, max: 8_000_000 },
  { label: "800萬-2000萬", min: 8_000_000, max: 20_000_000 },
  { label: "2000萬以上", min: 20_000_000, max: undefined },
] as const;

export const H28_AREA_PRESETS = [
  { label: "不限", min: undefined, max: undefined },
  { label: "300呎以下", min: undefined, max: 300 },
  { label: "300-500呎", min: 300, max: 500 },
  { label: "500-1000呎", min: 500, max: 1000 },
  { label: "1000-2000呎", min: 1000, max: 2000 },
  { label: "2000呎以上", min: 2000, max: undefined },
] as const;

export const H28_ROOM_OPTIONS = [
  { label: "開放式間隔", value: "studio" },
  { label: "1房", value: "1" },
  { label: "2房", value: "2" },
  { label: "3房", value: "3" },
  { label: "4房", value: "4" },
  { label: "5房以上", value: "5+" },
] as const;

export const H28_SORT_OPTIONS = [
  { value: "latest", label: "最新放盤" },
  { value: "price_asc", label: "價錢(低至高)" },
  { value: "price_desc", label: "價錢(高至低)" },
  { value: "area_gross_asc", label: "面積建築(低至高)" },
  { value: "area_gross_desc", label: "面積建築(高至低)" },
  { value: "area_saleable_asc", label: "面積實用(低至高)" },
  { value: "area_saleable_desc", label: "面積實用(高至低)" },
  { value: "psf_gross_asc", label: "呎價建築(低至高)" },
  { value: "psf_gross_desc", label: "呎價建築(高至低)" },
  { value: "psf_saleable_asc", label: "呎價實用(低至高)" },
  { value: "psf_saleable_desc", label: "呎價實用(高至低)" },
] as const;

export type H28Sort = (typeof H28_SORT_OPTIONS)[number]["value"];

/** All canonical tag strings used for include/exclude filtering */
export const H28_CATEGORY_TAGS = [
  "住宅",
  "私人屋苑",
  "居屋",
  "村屋",
  "獨立屋",
  "公屋",
  "唐樓",
  "洋樓",
  "單幢式大廈",
  "未補地價",
  "已補地價",
] as const;

export const H28_VIEW_TAGS = [
  "望山景",
  "望園景",
  "望開揚景",
  "望樓景",
  "望市景",
  "望海景",
  "望河景",
  "望泳池景",
] as const;

export const H28_DECORATION_TAGS = ["基本裝修", "雅緻裝修", "豪華裝修"] as const;

export const H28_PARKING_TAGS = ["連車位", "室內車位", "露天車位"] as const;

export const H28_FEATURE_TAGS = [
  "連花園",
  "歡迎大學生",
  "連租約",
  "有露台",
  "連天台",
  "連平台",
  "連套房",
  "有工人房",
  "複式單位",
  "全層單位",
  "有會所",
  "近地鐵站",
  "近大型商場",
  "優質校網",
  "另有無沐浴的廁所",
  "獨家盤",
  "有景觀",
  "有裝修",
] as const;

export const H28_ORIENTATION_TAGS = [
  "東",
  "東南",
  "南",
  "西南",
  "西",
  "西北",
  "北",
  "東北",
] as const;

export const H28_LISTING_TYPE_TAGS = ["業主盤", "大業主盤", "代理盤"] as const;

export const H28_FLOOR_TAGS = ["全幢", "高層", "中層", "低層", "地下", "地庫"] as const;

export const H28_KITCHEN_TAGS = ["梗廚", "開放式廚房", "沒有廚房"] as const;

export const H28_COOKING_TAGS = ["明火煮食"] as const;

export const H28_DEVELOPER_TAGS = [
  "新鴻基",
  "長實",
  "恒基",
  "新世界",
  "信和",
  "會德豐",
  "南豐",
  "華懋",
  "太古",
  "恒隆",
  "嘉里建設",
  "和記黃埔",
  "中國海外",
  "香港房協",
  "嘉華",
  "永泰",
  "九龍建業",
  "宏安",
  "香港興業",
  "保利",
  "其他發展商",
] as const;

export const H28_EXTRA_TAGS = ["有VR或影片", "拍賣", "黃金置頂盤", "VR"] as const;

export const H28_UNIVERSITY_TAGS = [
  "香港大學",
  "香港中文大學",
  "香港科技大學",
  "香港理工大學",
  "香港城市大學",
  "香港浸會大學",
  "嶺南大學",
  "香港樹仁大學",
  "香港教育大學",
  "香港恒生大學",
  "香港都會大學",
  "珠海學院",
  "聖方濟各大學",
] as const;

/** School net labels are dynamic; pattern matched at scrape time */
export const H28_SCHOOL_NET_PATTERN = /\d+校網\([^)]+\)/g;

export const H28_ALL_KNOWN_TAGS: readonly string[] = [
  ...H28_CATEGORY_TAGS,
  ...H28_VIEW_TAGS,
  ...H28_DECORATION_TAGS,
  ...H28_PARKING_TAGS,
  ...H28_FEATURE_TAGS,
  ...H28_ORIENTATION_TAGS,
  ...H28_LISTING_TYPE_TAGS,
  ...H28_FLOOR_TAGS,
  ...H28_KITCHEN_TAGS,
  ...H28_COOKING_TAGS,
  ...H28_DEVELOPER_TAGS,
  ...H28_EXTRA_TAGS,
  ...H28_UNIVERSITY_TAGS,
];

export const H28_FILTER_GROUPS: FilterGroup[] = [
  { id: "category", label: "類別", options: [...H28_CATEGORY_TAGS], triState: true },
  { id: "views", label: "景觀", options: [...H28_VIEW_TAGS], triState: true },
  { id: "decoration", label: "裝修", options: [...H28_DECORATION_TAGS], triState: true },
  { id: "parking", label: "車位", options: [...H28_PARKING_TAGS], triState: true },
  { id: "features", label: "單位特色", options: [...H28_FEATURE_TAGS], triState: true },
  { id: "orientation", label: "座向(客廳)", options: [...H28_ORIENTATION_TAGS], triState: true },
  { id: "listingType", label: "業主或代理", options: [...H28_LISTING_TYPE_TAGS], triState: true },
  { id: "floor", label: "樓層", options: [...H28_FLOOR_TAGS], triState: true },
  { id: "kitchen", label: "廚房類型", options: [...H28_KITCHEN_TAGS], triState: true },
  { id: "cooking", label: "廚房煮食模式", options: [...H28_COOKING_TAGS], triState: true },
  { id: "developer", label: "發展商", options: [...H28_DEVELOPER_TAGS], triState: true },
  { id: "extras", label: "更多選項", options: [...H28_EXTRA_TAGS], triState: true },
  { id: "university", label: "大學/大專院校", options: [...H28_UNIVERSITY_TAGS], triState: true },
];

/** Map tag label → filter group for AND/OR query semantics */
export function getTagGroupMap(): Map<string, FilterGroupId> {
  const map = new Map<string, FilterGroupId>();
  for (const group of H28_FILTER_GROUPS) {
    for (const option of group.options) {
      map.set(option, group.id);
    }
  }
  return map;
}

export function getGroupForTag(tag: string): FilterGroupId | "schoolNet" | "district" | null {
  const map = getTagGroupMap();
  if (map.has(tag)) return map.get(tag)!;
  if (/\d+校網/.test(tag)) return "schoolNet";
  return null;
}
