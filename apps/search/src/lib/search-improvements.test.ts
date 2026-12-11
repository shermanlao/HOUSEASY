import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  districtFromSchoolNetLabel,
  findDistrictInBoundedText,
  inferDistrictAndEstate,
} from "@/lib/district-inference";
import { buildEstateDistrictIndex } from "@/lib/estate-district-index";
import { containsDistrictToken } from "@/lib/school-net-districts";
import { computeListingBackfillPatch } from "@/lib/listing-backfill";
import {
  normalizeSearchToken,
  sqliteLikeEscape,
  tokenizeSearchQuery,
} from "@/lib/keyword-search";
import {
  isPlaceholderPriceDisplay,
  repairPriceFromDisplay,
  salePriceLooksLikeRent,
} from "@/lib/listing-price";
import { parsePriceToHkd } from "@/lib/normalize";
import { parseRoomsFromListingText, titleImpliesStudio } from "@/lib/listing-rooms";
import { refineListingTags } from "@/lib/listing-tag-refine";
import { listingTypeFromDetailUrl } from "@/lib/listing-type";

describe("listing type from URL", () => {
  it("uses buy/rent URL not price copy", () => {
    assert.equal(
      listingTypeFromDetailUrl("https://www.28hse.com/buy/apartment/property-1"),
      "sale"
    );
    assert.equal(
      listingTypeFromDetailUrl("https://www.28hse.com/rent/apartment/property-2"),
      "rent"
    );
  });
});

describe("district inference", () => {
  it("narrows school nets using context", () => {
    assert.equal(
      districtFromSchoolNetLabel("95校網(西貢區)", "將軍澳 康城"),
      "將軍澳"
    );
    assert.equal(
      districtFromSchoolNetLabel("64校網(葵青區)", "青衣 長安邨"),
      "青衣"
    );
  });

  it("does not map generic estate 村屋 via histogram", () => {
    const index = buildEstateDistrictIndex([
      { estate: "村屋", district: "元朗" },
      { estate: "村屋", district: "元朗" },
      { estate: "村屋", district: "元朗" },
    ]);
    const result = inferDistrictAndEstate({
      district: "未知地區",
      estate: "村屋",
      title: "近路邊 村屋",
      metadata: {},
      tags: [],
      estateDistrictHints: index.uniqueHints,
      ambiguousEstates: index.ambiguousEstates,
    });
    assert.equal(result.district, undefined);
  });

  it("prefers title over bare address when they conflict", () => {
    const result = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某苑",
      title: "【洪水橋】全新樓盤",
      address: "元朗",
      metadata: {},
      tags: [],
    });
    assert.equal(result.district, "洪水橋");
  });
});

describe("keyword search", () => {
  it("tokenizes multi-word queries", () => {
    assert.deepEqual(tokenizeSearchQuery("  元朗  兩房 "), ["元朗", "兩房"]);
  });

  it("escapes sqlite LIKE metacharacters", () => {
    assert.equal(sqliteLikeEscape("100%"), "100\\%");
    assert.equal(normalizeSearchToken("高层"), "高層");
  });
});

describe("price parsing", () => {
  it("parses comma-grouped sale 萬 figures", () => {
    assert.equal(parsePriceToHkd("售 $1,500 萬元", "sale"), 15_000_000);
    assert.equal(parsePriceToHkd("售 $3,100 萬元", "sale"), 31_000_000);
    assert.equal(!isPlaceholderPriceDisplay("售 $1,500 萬元", "sale"), true);
    assert.equal(!isPlaceholderPriceDisplay("售 $3,100 萬元", "sale"), true);
  });

  it("parses sale 億", () => {
    assert.equal(parsePriceToHkd("售$1.05億", "sale"), 105_000_000);
  });

  it("does not invent prices from placeholders", () => {
    assert.equal(parsePriceToHkd("售 $1", "sale"), null);
    assert.equal(repairPriceFromDisplay("sale", 1, "售 $1"), null);
  });

  it("keeps valid stored sale price when display has commas", () => {
    const kept = repairPriceFromDisplay(
      "sale",
      15_000_000,
      "售 $1,500 萬元"
    );
    assert.equal(kept, 15_000_000);
  });

  it("does not use 可收租 as sale price", () => {
    assert.equal(parsePriceToHkd("售 $800萬 可收租$14K", "sale"), 8_000_000);
    assert.equal(
      parsePriceToHkd("筍價出售 可收租$14K", "sale"),
      null
    );
    assert.ok(salePriceLooksLikeRent("sale", 14000, "可收租$14K"));
  });

  it("repairs rent prices that lost K", () => {
    assert.equal(parsePriceToHkd("租 $16", "rent"), 16_000);
    assert.equal(repairPriceFromDisplay("rent", 16, "租 $16"), 16_000);
  });
});

describe("studio / rooms parsing", () => {
  it("ignores price fragments when parsing rooms", () => {
    assert.equal(parseRoomsFromListingText("售 $190002房"), null);
  });
});

describe("floor tags", () => {
  it("drops scraped floor tags without floorLevel", () => {
    const tags = refineListingTags({
      tags: ["高層", "中層"],
      orientation: null,
      floorLevel: null,
    });
    assert.deepEqual(tags, []);
  });
});

describe("listing backfill patch", () => {
  it("district-only skips price/tags", () => {
    const patch = computeListingBackfillPatch(
      {
        id: "1",
        type: "sale",
        title: "沙田 第一城 兩房",
        description: "74校網(沙田區)",
        address: null,
        district: "未知地區",
        estate: "沙田第一城",
        price: 457,
        priceDisplay: "售 $457萬",
        rooms: null,
        orientation: null,
        floorLevel: "高層",
        tags: '["高層"]',
        metadata: "{}",
      },
      { districtOnly: true }
    );
    assert.ok(patch?.district);
    assert.equal(patch?.price, undefined);
    assert.equal(patch?.tags, undefined);
  });
});