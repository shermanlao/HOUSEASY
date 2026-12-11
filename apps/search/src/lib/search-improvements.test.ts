import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  districtFromSchoolNetLabel,
  findDistrictInBoundedText,
  inferDistrictAndEstate,
} from "@/lib/district-inference";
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
      districtFromSchoolNetLabel("98校網(離島區)", "東涌 映灣園"),
      "東涌"
    );
    assert.equal(districtFromSchoolNetLabel("98校網(離島區)", "未知標題"), undefined);
  });

  it("does not match 中環 inside 近機場中環", () => {
    assert.equal(containsDistrictToken("近機場中環", "中環"), false);
    assert.equal(findDistrictInBoundedText("青衣 上車屋苑"), "青衣");
  });

  it("prefers unknown over wrong text fill", () => {
    const result = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "北角道筍價2房",
      description: "近灣仔站",
      metadata: {},
      tags: [],
    });
    assert.equal(result.district, undefined);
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
  it("parses sale 億 and 萬", () => {
    assert.equal(parsePriceToHkd("售$1.05億", "sale"), 105_000_000);
    assert.equal(parsePriceToHkd("售 $457萬", "sale"), 4_570_000);
  });

  it("does not invent prices from placeholders", () => {
    assert.equal(parsePriceToHkd("售 $1", "sale"), null);
    assert.equal(parsePriceToHkd("售 $2", "sale"), null);
    assert.ok(isPlaceholderPriceDisplay("售 $1", "sale"));
    assert.equal(repairPriceFromDisplay("sale", 1, "售 $1"), null);
  });

  it("does not treat tax copy as asking price", () => {
    assert.equal(parsePriceToHkd("$100稅買2房", "sale"), null);
  });

  it("repairs rent prices that lost K", () => {
    assert.equal(parsePriceToHkd("租 $16", "rent"), 16_000);
    assert.equal(repairPriceFromDisplay("rent", 16, "租 $16"), 16_000);
  });

  it("ignores 可收租 on sale listings", () => {
    assert.equal(
      parsePriceToHkd("售 $800萬 可收租$14K", "sale"),
      8_000_000
    );
  });
});

describe("studio / rooms parsing", () => {
  it("ignores price fragments when parsing rooms", () => {
    assert.equal(parseRoomsFromListingText("售 $190002房"), null);
    assert.equal(parseRoomsFromListingText("實用兩房"), 2);
  });

  it("does not assign rooms to 開放式 from description noise", () => {
    assert.ok(titleImpliesStudio("元朗 開放式 Studio"));
    const patch = computeListingBackfillPatch({
      id: "1",
      type: "rent",
      title: "開放式 Studio flat",
      description: "兩房套廁可改",
      address: null,
      district: "元朗",
      estate: "某苑",
      price: 12000,
      priceDisplay: "租 $12,000",
      rooms: null,
      orientation: null,
      floorLevel: null,
      tags: "[]",
      metadata: "{}",
    });
    assert.notEqual(patch?.rooms, 2);
  });
});

describe("floor tags", () => {
  it("drops scraped floor tags without floorLevel", () => {
    const tags = refineListingTags({
      tags: ["高層", "中層", "住宅"],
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
        estate: "未知屋苑",
        price: 457,
        priceDisplay: "售 $457萬",
        rooms: null,
        orientation: null,
        floorLevel: "高層",
        tags: '["高層","住宅"]',
        metadata: "{}",
      },
      { districtOnly: true }
    );
    assert.ok(patch?.district);
    assert.equal(patch?.price, undefined);
    assert.equal(patch?.tags, undefined);
  });
});