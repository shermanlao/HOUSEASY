import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  OTHER_POI_CATEGORY,
  classifyNearbyPoiByName,
  extractNearbyPoiSection,
  nearbyPoisForDisplay,
  normalizeNearbyPoiCategory,
  parseNearbyPoisFromText,
} from "@/lib/nearby-poi";
import type { NearbyPoi } from "@/lib/listing-metadata";

function mislabeled(names: string[]): NearbyPoi[] {
  return names.map((name) => ({ category: "醫療", name, walkTime: "3 分鐘" }));
}

describe("nearby POI categorization", () => {
  it("ignores stray 醫療 copy before the 配套 block", () => {
    const body =
      "進階搜尋 醫療 保健 沒有資料 其他內容 " +
      "交通 旺角站 3分鐘步行 商場 朗豪坊 5分鐘步行 餐飲 沒有資料 " +
      "學校 沒有資料 銀行 沒有資料 醫療 油麻地診所 6分鐘步行 屋苑簡介 某某苑";

    const section = extractNearbyPoiSection(body);
    assert.ok(section.startsWith("交通"));
    assert.ok(!section.includes("進階搜尋"));

    const pois = parseNearbyPoisFromText(body);
    assert.deepEqual(
      pois?.map((p) => `${p.category}:${p.name}`),
      ["交通:旺角站", "商場:朗豪坊", "醫療:油麻地診所"],
    );
  });

  it("reclassifies transport names stored under 醫療", () => {
    assert.equal(normalizeNearbyPoiCategory("荔枝角巴士站", "醫療"), "交通");
    assert.equal(normalizeNearbyPoiCategory("油麻地診所", "交通"), "醫療");
  });

  it("reclassifies production mall names stored under 醫療", () => {
    assert.equal(classifyNearbyPoiByName("港灣豪庭廣場"), "商場");
    assert.equal(classifyNearbyPoiByName("黃埔天地"), "商場");
    assert.equal(classifyNearbyPoiByName("新港中心"), "商場");
    assert.equal(classifyNearbyPoiByName("麗城薈三期"), "商場");
    const shown = nearbyPoisForDisplay(
      mislabeled(["港灣豪庭廣場", "黃埔天地", "油麻地診所"]),
    );
    assert.deepEqual(
      shown.map((p) => `${p.category}:${p.name}`),
      ["商場:港灣豪庭廣場", "商場:黃埔天地", "醫療:油麻地診所"],
    );
  });

  it("reclassifies production restaurant and mall names from regression report", () => {
    const names = [
      "Italian Tomato",
      "譚仔雲南米線",
      "鳴虎拉麵",
      "必勝客",
      "Chotto Maki",
      "牛品台式火鍋",
      "Chicken Factory",
      "新天鵝堡",
      "海逸坊",
      "圍方",
      "Airside",
      "King Square",
      "大埔超級城",
      "Apm",
      "圓方",
      "七海商業中心",
      "太古城中心",
    ];
    const shown = nearbyPoisForDisplay(mislabeled(names));
    assert.equal(shown.length, names.length);
    assert.ok(!shown.some((p) => p.category === "醫療"));
    assert.equal(shown.find((p) => p.name === "必勝客")?.category, "餐飲");
    assert.equal(shown.find((p) => p.name === "圍方")?.category, "商場");
    assert.equal(shown.find((p) => p.name === "Italian Tomato")?.category, "餐飲");
  });

  it("keeps unclassified mislabeled 醫療 POIs under 其他配套 instead of hiding them", () => {
    const pois: NearbyPoi[] = [{ category: "醫療", name: "某某苑會所", walkTime: "2 分鐘" }];
    const shown = nearbyPoisForDisplay(pois);
    assert.equal(shown.length, 1);
    assert.equal(shown[0]?.category, OTHER_POI_CATEGORY);
  });

  it("keeps genuine clinics under 醫療 when mislabeled bucket was 醫療", () => {
    const shown = nearbyPoisForDisplay(
      mislabeled(["明愛診所", "瑪嘉烈醫院", "仁安醫院"]),
    );
    assert.ok(shown.every((p) => p.category === "醫療"));
  });

  it("does not invent POIs when block is absent", () => {
    assert.equal(parseNearbyPoisFromText("搜尋 醫療 保健 沒有資料"), undefined);
  });
});