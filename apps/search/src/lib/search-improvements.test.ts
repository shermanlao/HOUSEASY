import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  districtFromSchoolNetLabel,
  inferDistrictAndEstate,
  isAgentMarketingTitle,
  isDistrictInMarketingContext,
} from "@/lib/district-inference";
import { buildEstateDistrictIndex } from "@/lib/estate-district-index";
import {
  getCrossEstateDuplicateBucketKey,
  getDuplicateGroupKey,
} from "@/lib/listing-duplicate-key";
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
import { listingFiltersUsePublicCollapseCache } from "@/lib/listing-filters-query";
import { filterCollapsedSlicesForViewed } from "@/lib/listing-viewed-filter";

describe("public collapse cache eligibility", () => {
  it("ignores default areaType saleable and sort latest", () => {
    assert.equal(
      listingFiltersUsePublicCollapseCache(
        { sort: "latest", areaType: "saleable", page: 2 },
        null
      ),
      true
    );
  });

  it("disables cache when hideViewed is on", () => {
    assert.equal(
      listingFiltersUsePublicCollapseCache(
        { hideViewed: true, areaType: "saleable" },
        null
      ),
      false
    );
  });
});

describe("hide viewed filter", () => {
  it("hides collapsed row by id and duplicate key", () => {
    const slices = [
      {
        id: "a",
        type: "sale",
        sourceId: "28hse",
        estate: "某苑",
        saleableArea: 500,
        grossArea: null,
        propertyRefNo: "ABCD1234",
        price: 1,
        priceDisplay: "x",
        pricePerSaleableSqft: null,
        pricePerGrossSqft: null,
        estateAge: null,
        title: "某苑",
        postedAt: null,
        sourceUpdatedAt: null,
        fetchedAt: new Date(),
        nearestMtrWalkMinutes: null,
        district: "某區",
        description: null,
        address: null,
        tags: [],
        metadata: "{}",
      },
      {
        id: "b",
        type: "sale",
        sourceId: "28hse",
        estate: "某苑",
        saleableArea: 600,
        grossArea: null,
        propertyRefNo: null,
        price: 2,
        priceDisplay: "y",
        pricePerSaleableSqft: null,
        pricePerGrossSqft: null,
        estateAge: null,
        title: "某苑",
        postedAt: null,
        sourceUpdatedAt: null,
        fetchedAt: new Date(),
        nearestMtrWalkMinutes: null,
        district: "某區",
        description: null,
        address: null,
        tags: [],
        metadata: "{}",
      },
    ];
    const { filtered, hiddenCount } = filterCollapsedSlicesForViewed(slices, {
      listingIds: ["b"],
    });
    assert.equal(filtered.length, 1);
    assert.equal(hiddenCount, 1);
    assert.equal(filtered[0].id, "a");
  });
});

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

  it("uses bracket district on title head", () => {
    const result = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某苑",
      title: "【洪水橋】全新樓盤",
      address: null,
      metadata: {},
      tags: [],
    });
    assert.equal(result.district, "洪水橋");
  });

  it("ignores districts in travel or view marketing copy", () => {
    assert.ok(
      isDistrictInMarketingContext("東南中環海景", "中環", "東南中環海景".indexOf("中環"))
    );
    const tsingYi = inferDistrictAndEstate({
      district: "未知地區",
      estate: "盈翠",
      title: "東南中環海景",
      address: "青衣",
      metadata: { schoolNets: [{ label: "64校網(葵青區)" }] },
      tags: [],
    });
    assert.notEqual(tsingYi.district, "中環");
    const mins = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某苑",
      title: "14分鐘直達港島",
      metadata: {},
      tags: [],
    });
    assert.equal(mins.district, undefined);
    assert.equal(mins.regionOnly, undefined);
  });

  it("puts macro region labels in region only", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某苑",
      title: "",
      address: "九龍",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, undefined);
    assert.equal(r.region, "九龍");
    assert.equal(r.regionOnly, true);
  });
});

describe("duplicate grouping", () => {
  it("estate-scoped keys differ; reliable Novo refs share cross bucket", () => {
    const mRef = {
      type: "sale" as const,
      saleableArea: 358,
      grossArea: 400,
      propertyRefNo: "M351932932",
    };
    assert.notEqual(
      getDuplicateGroupKey({ estate: "偉華中心", ...mRef }),
      getDuplicateGroupKey({ estate: "超筍廣告標題", ...mRef })
    );
    const novo = {
      type: "sale" as const,
      saleableArea: 590,
      grossArea: 700,
      propertyRefNo: "CZG809",
    };
    assert.equal(
      getCrossEstateDuplicateBucketKey({ estate: "Novo Land", ...novo }),
      "sale|CZG809|590"
    );
    assert.equal(
      getCrossEstateDuplicateBucketKey({ estate: "驚喜價廣告", ...novo }),
      "sale|CZG809|590"
    );
    assert.equal(
      getCrossEstateDuplicateBucketKey({
        type: "rent",
        estate: "啟岸",
        saleableArea: 196,
        grossArea: 220,
        propertyRefNo: "B007218",
      }),
      "rent|B007218|196"
    );
    assert.equal(getCrossEstateDuplicateBucketKey({
      type: "sale",
      estate: "黃埔",
      saleableArea: 1100,
      propertyRefNo: "W123456",
    }), null);
  });

  it("skips short refs and generic estates", () => {
    assert.equal(
      getDuplicateGroupKey({
        type: "sale",
        estate: "村屋",
        saleableArea: 700,
        grossArea: null,
        metadata: { propertyRefNo: "LM" },
      }),
      null
    );
    assert.equal(
      getDuplicateGroupKey({
        type: "sale",
        estate: "某苑",
        saleableArea: 500,
        grossArea: null,
        metadata: { propertyRefNo: "C" },
      }),
      null
    );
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

  it("does not repair unit rent from carpark monthly copy", () => {
    assert.equal(repairPriceFromDisplay("rent", 1, "車位月租$1XXX"), 1);
    assert.equal(
      repairPriceFromDisplay("rent", 1, "租$1", "車位月租$1XXX"),
      1
    );
  });
});

describe("agent marketing titles", () => {
  it("does not infer district from agent service-area description", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某園",
      title: "白石角三房",
      address: "科進路12號",
      description:
        "新界東豪宅大量買賣，租盤 （沙田，大圍，馬鞍山，大埔）",
      metadata: { schoolNets: [{ label: "89校網(沙田區)" }] },
      tags: [],
    });
    assert.notEqual(r.district, "馬鞍山");
  });

  it("skips district from 租盤專家 slogans", () => {
    assert.ok(isAgentMarketingTitle("大圍 租盤專家"));
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "某苑",
      title: "大圍 租盤專家",
      address: "承豐道23號 啟德",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "啟德");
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