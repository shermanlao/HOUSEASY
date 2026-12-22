/**
 * Rerunnable regression fixtures for district inference and related listing logic.
 * Extend this file when preview review finds a new bad case — avoid one-off manual checks.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  type DistrictInferenceInput,
} from "@/lib/district-inference";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import {
  compareListingsForCollapseSort,
  sortCollapseSlices,
  toCollapseSlice,
} from "@/lib/listing-collapse";
import { countUnknownAgeIncluded } from "@/lib/listing-post-collapse-filters";
import {
  hasContradictoryAreas,
  resolvePsfForAreaType,
  resolvePricePerSaleableSqft,
} from "@/lib/listing-psf";

type DistrictRegressionCase = {
  listingId: string;
  input: DistrictInferenceInput;
  expectDistrict?: string;
  forbidDistrict?: string;
};

const MARKETING_ESTATE_2287151 =
  "銅鑼灣套房交通生活便利，地鐡站一分鐘";

function displayedListingDistrict(input: DistrictInferenceInput): string {
  return resolveEffectiveLocation({
    district: input.district ?? "未知地區",
    estate: input.estate ?? "未知屋苑",
    title: input.title ?? "",
    description: input.description,
    address: input.address,
    metadata: input.metadata ?? undefined,
    tags: input.tags ?? [],
  }).district;
}

const DISTRICT_REGRESSION_CASES: DistrictRegressionCase[] = [
  {
    listingId: "2287151",
    input: {
      district: "未知地區",
      estate: MARKETING_ESTATE_2287151,
      title: MARKETING_ESTATE_2287151,
      address: "德輔道西",
      description: "近香港大學",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "銅鑼灣",
    expectDistrict: "西營盤",
  },
  {
    listingId: "4002313",
    input: {
      district: "未知地區",
      estate: "銅鑼灣(禮賢大厦)洋樓開放式套房",
      title: "銅鑼灣(禮賢大厦)洋樓開放式套房",
      address: "近金巴利道",
      description: "鄰近理工大学",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "銅鑼灣",
    expectDistrict: "尖沙咀",
  },
  {
    listingId: "3998791",
    input: {
      district: "未知地區",
      estate: "北角(美輪大厦)一房一廳",
      title: "北角(美輪大厦)一房一廳",
      address: "廣東道543-553號",
      description: "鄰近高铁站，柯士甸站",
      metadata: {},
      tags: ["31校網(油尖旺區)"],
    },
    forbidDistrict: "北角",
    expectDistrict: "油麻地",
  },
  {
    listingId: "4031992",
    input: {
      district: "未知地區",
      estate: "旺角One Soho一房",
      title: "旺角One Soho一房",
      address: "馬頭角道50號",
      description: "土瓜灣／宋王臺《迎豐》",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "旺角",
    expectDistrict: "土瓜灣",
  },
  {
    listingId: "4048652",
    input: {
      district: "未知地區",
      estate: "旺角One Soho一房",
      title: "旺角One Soho一房",
      address: "賈炳達道33號",
      description: "曉薈近宋皇臺站 九龍城",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "旺角",
    expectDistrict: "九龍城",
  },
  {
    listingId: "4065886",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "德輔道西224-226號",
      description: "近西營盤站",
      metadata: {},
      tags: [],
    },
    expectDistrict: "西營盤",
    forbidDistrict: "堅尼地城",
  },
  {
    listingId: "4038388",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "順寧道501-511號",
      description: "歡迎預約，分行界限街43號，近太子站A出口",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "長沙灣",
  },
  {
    listingId: "4102769",
    input: {
      district: "未知地區",
      estate: "君柏",
      title: "3房",
      address: "亞皆老街204號",
      description: "小學31校網（尖沙咀），鄰近旺角",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "尖沙咀",
  },
  {
    listingId: "4086190",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "月華街50號",
      description: "本公司主要代理區域：九龍塘、何文田、太子、深水埗",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "觀塘",
  },
  {
    listingId: "4073011",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "海壇街201號",
      description: "主要代理區域 長沙灣、深水埗、太子",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "深水埗",
  },
  {
    listingId: "4073227",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "觀塘 2房",
      address: "恆安街18號",
      description: "啟德樓市的整體特色與優勢令人留意，歡迎約睇",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "啟德",
    expectDistrict: "觀塘",
  },
  {
    listingId: "3939753",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "灣仔筍價靚裝修一房單位",
      address: "永豐街18號 灣仔",
      metadata: {},
      tags: [],
    },
    expectDistrict: "灣仔",
  },
  {
    listingId: "珀麗路-馬灣",
    input: {
      district: "未知地區",
      estate: "珀麗灣",
      title: "珀麗灣兩房",
      address: "珀麗路8號 馬灣",
      description: "巴士路線：230R 九龍站 - 尖東 - 南昌 - (馬灣挪亞方舟)",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "南昌",
    expectDistrict: "馬灣",
  },
  {
    listingId: "street-太子道東",
    input: {
      district: "未知地區",
      estate: "譽·港灣",
      title: "譽·港灣 2房",
      address: "太子道東638號 (新蒲崗)",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "新蒲崗",
  },
  {
    listingId: "street-太子道西",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "太子道西377號 何文田",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "何文田",
  },
  {
    listingId: "street-大埔道",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "大埔道99號",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "大埔",
  },
  {
    listingId: "堡壘街-炮台山",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "灣仔筍價靚裝修一房單位",
      address: "堡壘街3號",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "大角咀",
    expectDistrict: "炮台山",
  },
  {
    listingId: "street-啟德道",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "啟德道18號",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "啟德",
  },
];

function sliceForSort(
  id: string,
  price: number,
  saleableArea: number,
  pricePerSaleableSqft: number | null
) {
  return toCollapseSlice({
    id,
    type: "sale",
    sourceId: "28hse",
    estate: "測試屋苑",
    saleableArea,
    grossArea: saleableArea + 200,
    propertyRefNo: null,
    price,
    priceDisplay: `售 $${price / 10_000}萬`,
    pricePerSaleableSqft,
    pricePerGrossSqft: null,
    estateAge: null,
    title: "測試",
    postedAt: new Date("2026-12-01"),
    sourceUpdatedAt: null,
    fetchedAt: new Date("2026-12-01"),
    metadata: "{}",
    district: "沙田",
    description: null,
    address: null,
    tags: "[]",
  });
}

describe("listing inference regression suite", () => {
  for (const row of DISTRICT_REGRESSION_CASES) {
    it(`district ${row.listingId} (displayed)`, () => {
      const district = displayedListingDistrict(row.input);
      if (row.forbidDistrict) {
        assert.notEqual(
          district,
          row.forbidDistrict,
          `listing ${row.listingId} must not display ${row.forbidDistrict}`
        );
      }
      if (row.expectDistrict) {
        assert.equal(district, row.expectDistrict, `listing ${row.listingId}`);
      }
    });
  }

  it("saleable psf sort ascending uses price÷saleable", () => {
    const low = sliceForSort("low", 4_000_000, 1000, 9999);
    const high = sliceForSort("high", 8_000_000, 1000, 1);
    const sorted = sortCollapseSlices([high, low], "psf_saleable_asc");
    assert.equal(sorted[0]?.id, "low");
    assert.ok(
      compareListingsForCollapseSort(low, high, "psf_saleable_asc") < 0
    );
    assert.equal(resolvePsfForAreaType(low, "saleable"), 4000);
  });

  it("contradictory saleable/gross areas yield no psf", () => {
    assert.equal(hasContradictoryAreas(651, 368), true);
    assert.equal(
      resolvePricePerSaleableSqft({
        type: "sale",
        price: 3_800_000,
        saleableArea: 651,
        grossArea: 368,
        pricePerSaleableSqft: 10_326,
      }),
      null
    );
  });

  it("unknown-age rows count when age filter active", () => {
    const withAge = sliceForSort("a", 5_000_000, 500, 10_000);
    withAge.estateAge = 12;
    const unknown = sliceForSort("b", 4_000_000, 400, 10_000);
    unknown.estateAge = null;
    const count = countUnknownAgeIncluded([withAge, unknown], {
      minAge: 5,
      maxAge: 30,
    });
    assert.equal(count, 1);
  });
});