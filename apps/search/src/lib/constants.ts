export const DATA_SOURCES = {
  "28hse": {
    id: "28hse",
    nameZh: "28Hse",
    nameEn: "28Hse",
    url: "https://www.28hse.com",
    attributionText: "資料來源：28Hse",
  },
  squarefoot: {
    id: "squarefoot",
    nameZh: "Squarefoot",
    nameEn: "Squarefoot",
    url: "https://www.squarefoot.com.hk",
    attributionText: "資料來源：Squarefoot",
  },
  centanet_opendata: {
    id: "centanet_opendata",
    nameZh: "中原地產 Open Data",
    nameEn: "Centaline Open Data",
    url: "https://hkdata.centanet.com",
    attributionText: "資料來源：政府統計處及中原地圖",
  },
  houseasy_user: {
    id: "houseasy_user",
    nameZh: "Houseasy 用戶刊登",
    nameEn: "Houseasy user listing",
    url: "https://houseasy.io/terms",
    attributionText: "用戶於 Houseasy 刊登",
  },
} as const;

export const USER_LISTING_SOURCE_ID = "houseasy_user" as const;

export type ListingSource = "28hse" | "squarefoot" | "houseasy_user";

export const HK_DISTRICTS = [
  "港島",
  "九龍",
  "新界東",
  "新界西",
  "離島",
] as const;

export function formatPrice(price: number | null | undefined): string {
  if (price == null) return "價格面議";
  if (price >= 10000) return `$${(price / 10000).toFixed(0)}萬`;
  return `$${price.toLocaleString()}`;
}

export function formatSqft(area: number | null | undefined): string {
  if (area == null) return "—";
  return `${area.toLocaleString()} 呎`;
}
