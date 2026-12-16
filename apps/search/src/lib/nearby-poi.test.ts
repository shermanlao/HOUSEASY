import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyNearbyPoiByName,
  extractNearbyPoiSection,
  nearbyPoisForDisplay,
  normalizeNearbyPoiCategory,
  parseNearbyPoisFromText,
} from "@/lib/nearby-poi";
import type { NearbyPoi } from "@/lib/listing-metadata";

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
    const mislabeled: NearbyPoi[] = [
      { category: "醫療", name: "港灣豪庭廣場", walkTime: "3 分鐘" },
      { category: "醫療", name: "黃埔天地", walkTime: "5 分鐘" },
      { category: "醫療", name: "油麻地診所", walkTime: "8 分鐘" },
    ];
    const shown = nearbyPoisForDisplay(mislabeled);
    assert.deepEqual(
      shown.map((p) => `${p.category}:${p.name}`),
      ["商場:港灣豪庭廣場", "商場:黃埔天地", "醫療:油麻地診所"],
    );
  });

  it("reclassifies schools, banks, and restaurants mislabeled as 醫療", () => {
    assert.equal(normalizeNearbyPoiCategory("聖公會基恩小學", "醫療"), "學校");
    assert.equal(normalizeNearbyPoiCategory("恒生銀行", "醫療"), "銀行");
    assert.equal(normalizeNearbyPoiCategory("金飯館", "醫療"), "餐飲");
  });

  it("drops 醫療 rows that are not medical and cannot be classified", () => {
    const pois: NearbyPoi[] = [{ category: "醫療", name: "某某苑會所", walkTime: "2 分鐘" }];
    assert.equal(nearbyPoisForDisplay(pois).length, 0);
  });

  it("does not invent POIs when block is absent", () => {
    assert.equal(parseNearbyPoisFromText("搜尋 醫療 保健 沒有資料"), undefined);
  });
});