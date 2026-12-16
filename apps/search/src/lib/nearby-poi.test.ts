import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  extractNearbyPoiSection,
  normalizeNearbyPoiCategory,
  parseNearbyPoisFromText,
} from "@/lib/nearby-poi";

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

  it("does not invent POIs when block is absent", () => {
    assert.equal(parseNearbyPoisFromText("搜尋 醫療 保健 沒有資料"), undefined);
  });
});