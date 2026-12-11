import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  districtFromSchoolNetLabel,
  findDistrictInText,
  inferDistrictAndEstate,
} from "@/lib/district-inference";
import { computeListingBackfillPatch } from "@/lib/listing-backfill";
import { tokenizeSearchQuery, escapeLikePattern } from "@/lib/keyword-search";
import { parsePriceToHkd } from "@/lib/normalize";
import { parseRoomsFromListingText } from "@/lib/listing-rooms";

describe("district inference", () => {
  it("maps school-net labels to districts", () => {
    assert.equal(districtFromSchoolNetLabel("74校網(元朗區)"), "元朗");
    assert.equal(districtFromSchoolNetLabel("88校網(沙田區)"), "沙田");
  });

  it("fills unknown district from title and tags", () => {
    const result = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "元朗 兩房 交通方便",
      tags: ["74校網(元朗區)"],
      metadata: {},
    });
    assert.equal(result.district, "元朗");
  });

  it("maps english place names", () => {
    assert.equal(findDistrictInText("Near Yuen Long station"), "元朗");
  });
});

describe("keyword search", () => {
  it("tokenizes multi-word queries", () => {
    assert.deepEqual(tokenizeSearchQuery("  元朗  兩房 "), ["元朗", "兩房"]);
  });

  it("escapes SQL LIKE wildcards", () => {
    assert.equal(escapeLikePattern("100%"), "100\\%");
  });
});

describe("price parsing", () => {
  it("parses sale prices in wan", () => {
    assert.equal(parsePriceToHkd("售 $457萬", "sale"), 4_570_000);
    assert.equal(parsePriceToHkd("售 $457", "sale"), 4_570_000);
  });

  it("parses rent with K suffix", () => {
    assert.equal(parsePriceToHkd("租 $14.5K", "rent"), 14_500);
  });
});

describe("studio / rooms parsing", () => {
  it("ignores price fragments when parsing rooms", () => {
    assert.equal(parseRoomsFromListingText("售 $190002房"), null);
    assert.equal(parseRoomsFromListingText("實用兩房"), 2);
  });
});

describe("listing backfill patch", () => {
  it("only patches unknown district rows", () => {
    const patch = computeListingBackfillPatch({
      id: "1",
      type: "sale",
      title: "沙田 第一城 兩房",
      description: "74校網(沙田區)",
      address: null,
      district: "未知地區",
      estate: "未知屋苑",
      price: 457,
      priceDisplay: "售 $457萬",
      rooms: null,
      orientation: null,
      floorLevel: "高層",
      tags: "[]",
      metadata: "{}",
    });
    assert.ok(patch);
    assert.equal(patch?.district, "沙田");
    assert.equal(patch?.price, 4_570_000);
  });

  it("does not overwrite valid districts", () => {
    const patch = computeListingBackfillPatch({
      id: "2",
      type: "rent",
      title: "元朗 開放式",
      description: null,
      address: null,
      district: "元朗",
      estate: "嘉湖山莊",
      price: 14_500,
      priceDisplay: "租 $14.5K",
      rooms: 0,
      orientation: null,
      floorLevel: null,
      tags: "[]",
      metadata: "{}",
    });
    if (patch?.district || patch?.estate) {
      assert.fail("should not change known district or estate");
    }
  });
});