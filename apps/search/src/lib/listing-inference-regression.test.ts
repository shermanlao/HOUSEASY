/**
 * Rerunnable regression fixtures — extend when preview finds new bad cases.
 * District assertions use resolveEffectiveLocation (same as listing detail / API).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { DistrictInferenceInput } from "@/lib/district-inference";
import { resolveEffectiveLocation } from "@/lib/listing-effective-location";
import {
  compareListingsForCollapseSort,
  sortCollapseSlices,
  toCollapseSlice,
} from "@/lib/listing-collapse";
import {
  countUnknownAgeIncluded,
  filterCollapsedListingSlices,
} from "@/lib/listing-post-collapse-filters";
import type { ListingFilters } from "@/lib/listing-filters";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import {
  hasContradictoryAreas,
  resolvePsfForAreaType,
  resolvePricePerSaleableSqft,
} from "@/lib/listing-psf";

const STORED_2287151_ESTATE_TITLE =
  "銅鑼灣套房交通生活便利，地鐡站一分鐘";
const STORED_4002313_ESTATE_TITLE =
  "銅鑼灣(禮賢大厦)洋樓開放式套房，有傢电，大小任擇，月租7000元起包差管，有匙";
const STORED_3998791_ESTATE_TITLE =
  "北角(美輪大厦)一房一廳靓套房，有傢电，高層光猛，地鐵出口，月租10900元全包";
const STORED_4031992_4048652_ESTATE_TITLE =
  "旺角One Soho一房｜2分鐘到港鐵及朗豪坊｜配套完善 市區核心筍盤等你承租";
const STORED_4085123_ESTATE_TITLE =
  "旺角朗豪坊「one soho」特高樓底一房！優質用料";
const STORED_4081546_ESTATE_TITLE =
  "太子站！實用三房套房！有會所！交通方便";
const STORED_4009834_ESTATE_TITLE =
  "灣仔兩房實用間隔 有雪櫃洗衣機 歡迎查詢";
const STORED_4064580_ESTATE_TITLE =
  "灣仔兩房 交通方便 拎包入住 傢俬齊全。業主友好 歡迎合作。";
const STORED_4036349_ESTATE_TITLE =
  "新鴻基 太子道西 233 東南4房樓王 罕有放售";

type DistrictRegressionCase = {
  listingId: string;
  input: DistrictInferenceInput;
  expectDistrict?: string;
  allowDistricts?: string[];
  forbidDistrict?: string;
};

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
      estate: STORED_2287151_ESTATE_TITLE,
      title: STORED_2287151_ESTATE_TITLE,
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
      estate: STORED_4002313_ESTATE_TITLE,
      title: STORED_4002313_ESTATE_TITLE,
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
      estate: STORED_3998791_ESTATE_TITLE,
      title: STORED_3998791_ESTATE_TITLE,
      address: "廣東道543-553號",
      description: "鄰近高铁站，柯士甸站",
      metadata: {},
      tags: ["31校網(油尖旺區)"],
    },
    forbidDistrict: "北角",
    allowDistricts: ["油麻地", "佐敦"],
  },
  {
    listingId: "4031992",
    input: {
      district: "未知地區",
      estate: STORED_4031992_4048652_ESTATE_TITLE,
      title: STORED_4031992_4048652_ESTATE_TITLE,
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
      estate: STORED_4031992_4048652_ESTATE_TITLE,
      title: STORED_4031992_4048652_ESTATE_TITLE,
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
    listingId: "4030271",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "德輔道西328號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "石塘咀",
  },
  {
    listingId: "4092514",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "港景峯 2房",
      address: "廣東道188號",
      description: "尖沙咀核心",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "4085550",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "港景峯",
      address: "廣東道188號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "3351316",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "廣東道188號",
      address: "廣東道188號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "4053777",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "租盤",
      address: "廣東道188號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "4004984",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "2房",
      address: "廣東道188號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "4016520",
    input: {
      district: "未知地區",
      estate: "港景峯",
      title: "3房",
      address: "廣東道188號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
    forbidDistrict: "油麻地",
  },
  {
    listingId: "4049654",
    input: {
      district: "未知地區",
      estate: "宏華大廈",
      title: "宏華大廈",
      address: "廣東道1231-1231A號",
      description: "太子廣東道",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "油麻地",
    expectDistrict: "太子",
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
      title: "君柏 3房",
      address: "亞皆老街204號",
      description: "小學31校網（尖沙咀），鄰近旺角",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "尖沙咀",
    expectDistrict: "未知地區",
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
    listingId: "3901146",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "北河街124A號",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "佐敦",
  },
  {
    listingId: "3918512",
    input: {
      district: "未知地區",
      estate: "太子道西套房24小時CCTV, 平地電梯，獨立廚廁",
      title: "太子道西套房24小時CCTV, 平地電梯，獨立廚廁",
      address: "太子道西206-208號",
      metadata: {},
      tags: [],
    },
    forbidDistrict: "太子",
    expectDistrict: "未知地區",
  },
  {
    listingId: "4009834",
    input: {
      district: "未知地區",
      estate: STORED_4009834_ESTATE_TITLE,
      title: STORED_4009834_ESTATE_TITLE,
      address: "荷李活道198-202號",
      description: "祺安大廈位於上環荷李活道198-202號",
      metadata: {},
      tags: ["11校網(中西區)"],
    },
    forbidDistrict: "灣仔",
    expectDistrict: "上環",
  },
  {
    listingId: "4100171",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "石硤尾站 BP",
      address: "巴域街1號",
      metadata: {},
      tags: ["40校網(深水埗區)"],
    },
    forbidDistrict: "旺角",
    allowDistricts: ["石硤尾", "長沙灣", "深水埗", "未知地區"],
  },
  {
    listingId: "4081546",
    input: {
      district: "未知地區",
      estate: STORED_4081546_ESTATE_TITLE,
      title: STORED_4081546_ESTATE_TITLE,
      address: "巴域街1號",
      description: "鄰近石硤尾站及深水埗站",
      metadata: {},
      tags: ["40校網(深水埗區)"],
    },
    forbidDistrict: "太子",
    allowDistricts: ["石硤尾", "長沙灣", "深水埗", "未知地區"],
  },
  {
    listingId: "4036349",
    input: {
      district: "未知地區",
      estate: STORED_4036349_ESTATE_TITLE,
      title: STORED_4036349_ESTATE_TITLE,
      address: "太子道西233號",
      description: "太子道西",
      metadata: {},
      tags: ["34校網(九龍城區)"],
    },
    forbidDistrict: "太子",
    allowDistricts: ["未知地區", "九龍城", "何文田", "紅磡", "土瓜灣", "啟德"],
  },
  {
    listingId: "4064580",
    input: {
      district: "未知地區",
      estate: STORED_4064580_ESTATE_TITLE,
      title: STORED_4064580_ESTATE_TITLE,
      address: "庄士敦道36-42号",
      metadata: {},
      tags: ["12校網(灣仔區)"],
    },
    expectDistrict: "灣仔",
  },
  {
    listingId: "4117995",
    input: {
      district: "未知地區",
      estate: "旺角 朗豪坊",
      title: "One Soho 2房",
      address: "山東街32B號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "旺角",
  },
  {
    listingId: "4085123",
    input: {
      district: "未知地區",
      estate: STORED_4085123_ESTATE_TITLE,
      title: STORED_4085123_ESTATE_TITLE,
      address: "巴域街1號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "旺角",
  },
  {
    listingId: "4049282",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "尖沙咀 2房 向海",
      address: "近天文台道",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
  },
  {
    listingId: "3829889",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "尖沙咀 3房",
      address: "近天文台道",
      metadata: {},
      tags: [],
    },
    expectDistrict: "尖沙咀",
  },
  {
    listingId: "3858684",
    input: {
      district: "未知地區",
      estate: "佐敦(恒昌大厦)",
      title: "佐敦(恒昌大厦)",
      address: "上海街20-26號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "佐敦",
  },
  {
    listingId: "4004983",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "旺角 2房",
      address: "上海街684號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "旺角",
  },
  {
    listingId: "3988856",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "銅鑼灣 2房",
      address: "禮頓道",
      metadata: {},
      tags: [],
    },
    expectDistrict: "銅鑼灣",
  },
  {
    listingId: "4063945",
    input: {
      district: "未知地區",
      estate: "東堤灣畔",
      title: "東堤灣畔 2房",
      address: "慶東街1號",
      description: "東涌",
      metadata: {},
      tags: [],
    },
    expectDistrict: "東涌",
  },
  {
    listingId: "4025278",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "迎康街6號",
      description: "東涌",
      metadata: {},
      tags: [],
    },
    expectDistrict: "東涌",
  },
  {
    listingId: "4043538",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "舊墟直街23號",
      description: "大埔",
      metadata: {},
      tags: [],
    },
    expectDistrict: "大埔",
  },
  {
    listingId: "3991235",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "LeMont",
      address: "馬窩路19號",
      description: "大埔 LeMont",
      metadata: {},
      tags: [],
    },
    expectDistrict: "大埔",
  },
  {
    listingId: "3485300",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "樂翠街21號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "屯門",
  },
  {
    listingId: "4041772",
    input: {
      district: "未知地區",
      estate: "盈翠半島",
      title: "盈翠半島",
      address: "青敬路33號",
      description: "青衣",
      metadata: {},
      tags: [],
    },
    expectDistrict: "青衣",
  },
  {
    listingId: "4028735",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "常盛街17號",
      metadata: {},
      tags: [],
    },
    expectDistrict: "何文田",
  },
  {
    listingId: "4070842",
    input: {
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "青山公路洪水桥段",
      description: "洪水橋",
      metadata: {},
      tags: [],
    },
    expectDistrict: "洪水橋",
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
];

function sliceForSort(
  id: string,
  price: number,
  saleableArea: number,
  pricePerSaleableSqft: number | null,
  extras?: {
    estateAge?: number | null;
    mtrWalkMinutes?: number | null;
    grossArea?: number;
    pricePerGrossSqft?: number | null;
  }
) {
  const grossArea = extras?.grossArea ?? saleableArea + 200;
  const metadata =
    extras?.mtrWalkMinutes != null
      ? JSON.stringify({ nearestMtrWalkMinutes: extras.mtrWalkMinutes })
      : "{}";
  return toCollapseSlice({
    id,
    type: "sale",
    sourceId: "28hse",
    estate: "測試屋苑",
    saleableArea,
    grossArea,
    propertyRefNo: null,
    price,
    priceDisplay: `售 $${price / 10_000}萬`,
    pricePerSaleableSqft,
    pricePerGrossSqft: extras?.pricePerGrossSqft ?? null,
    estateAge: extras?.estateAge ?? null,
    title: "測試",
    postedAt: new Date("2026-12-01"),
    sourceUpdatedAt: null,
    fetchedAt: new Date("2026-12-01"),
    metadata,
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
      if (row.allowDistricts?.length) {
        assert.ok(
          row.allowDistricts.includes(district),
          `listing ${row.listingId} expected one of ${row.allowDistricts.join(", ")}, got ${district}`
        );
      } else if (row.expectDistrict) {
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

  it("saleable psf sort descending", () => {
    const low = sliceForSort("low", 4_000_000, 1000, null);
    const high = sliceForSort("high", 8_000_000, 1000, null);
    assert.ok(
      compareListingsForCollapseSort(high, low, "psf_saleable_desc") < 0
    );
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

  const CONTRADICTORY_PSF_ROWS: Array<{
    listingId: string;
    price: number;
    saleableArea: number;
    grossArea: number;
    storedSaleablePsf: number;
  }> = [
    { listingId: "3793291", price: 5_119_800, saleableArea: 600, grossArea: 520, storedSaleablePsf: 8_533 },
    { listingId: "4037666", price: 3_531_600, saleableArea: 450, grossArea: 400, storedSaleablePsf: 7_848 },
    { listingId: "4056122", price: 4_763_250, saleableArea: 450, grossArea: 410, storedSaleablePsf: 10_585 },
    { listingId: "4064416", price: 4_464_300, saleableArea: 450, grossArea: 420, storedSaleablePsf: 9_925 },
    { listingId: "4068082", price: 6_211_200, saleableArea: 450, grossArea: 400, storedSaleablePsf: 13_816 },
    { listingId: "4073680", price: 6_630_000, saleableArea: 450, grossArea: 430, storedSaleablePsf: 14_740 },
    { listingId: "4099432", price: 7_140_750, saleableArea: 450, grossArea: 420, storedSaleablePsf: 15_873 },
  ];

  for (const row of CONTRADICTORY_PSF_ROWS) {
    it(`contradictory areas show no saleable psf (${row.listingId})`, () => {
      assert.equal(hasContradictoryAreas(row.saleableArea, row.grossArea), true);
      assert.equal(
        resolvePricePerSaleableSqft({
          type: "sale",
          price: row.price,
          saleableArea: row.saleableArea,
          grossArea: row.grossArea,
          pricePerSaleableSqft: row.storedSaleablePsf,
        }),
        null,
        `listing ${row.listingId}`
      );
    });
  }

  it("psf range filters exclude contradictory-area listings (4056122, 4037666, 4037918, 4089297)", () => {
    const row4056122 = sliceForSort(
      "4056122",
      4_763_250,
      450,
      10_585,
      { grossArea: 410 }
    );
    const row4037666 = sliceForSort(
      "4037666",
      3_531_600,
      450,
      7_848,
      { grossArea: 400 }
    );
    const row4037918 = sliceForSort("4037918", 3_888_000, 446, null, {
      grossArea: 432,
      pricePerGrossSqft: 9_000,
    });
    const row4089297 = sliceForSort("4089297", 4_005_000, 474, null, {
      grossArea: 445,
      pricePerGrossSqft: 9_000,
    });
    const all = [row4056122, row4037666, row4037918, row4089297];

    assert.equal(
      filterCollapsedListingSlices(all, { minPsf: 10_000, maxPsf: 12_000, psfAreaType: "saleable" }).length,
      0
    );
    assert.equal(
      filterCollapsedListingSlices(all, { maxPsf: 8_000, psfAreaType: "saleable" }).length,
      0
    );
    assert.equal(
      filterCollapsedListingSlices(all, {
        minPsf: 8_000,
        maxPsf: 10_000,
        psfAreaType: "gross",
      }).length,
      0
    );
  });

  it("unknown-age listings stay visible when age filter active", () => {
    const withAge = sliceForSort("a", 5_000_000, 500, 10_000, { estateAge: 12 });
    const unknown = sliceForSort("b", 4_000_000, 400, 10_000, {
      estateAge: null,
    });
    const filters: ListingFilters = { minAge: 5, maxAge: 30 };
    const count = countUnknownAgeIncluded([withAge, unknown], filters);
    assert.equal(count, 1);
    const kept = filterCollapsedListingSlices([withAge, unknown], filters, {
      areaType: "saleable",
    });
    assert.equal(kept.length, 2);
  });

  it("mtr walk filter uses shortest station walk", () => {
    assert.equal(
      nearestMtrWalkMinutesFromPois([
        { category: "交通", name: "港鐵黃埔站", walkTime: "8 分鐘" },
        { category: "交通", name: "地鐵旺角站", walkTime: "5 分鐘" },
      ]),
      5
    );
    const near = sliceForSort("near", 5_000_000, 500, 10_000, {
      mtrWalkMinutes: 4,
    });
    const far = sliceForSort("far", 4_000_000, 400, 10_000, {
      mtrWalkMinutes: 12,
    });
    const filters: ListingFilters = { maxMtrWalk: 8 };
    const kept = filterCollapsedListingSlices([far, near], filters, {
      areaType: "saleable",
    });
    assert.equal(kept.length, 1);
    assert.equal(kept[0]?.id, "near");
  });
});