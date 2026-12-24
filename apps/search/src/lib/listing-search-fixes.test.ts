import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareListingsForSort } from "@/lib/listing-filter-query";
import {
  collapseDuplicateListingSlices,
  compareListingsForCollapseSort,
  sortCollapseSlices,
  toCollapseSlice,
} from "@/lib/listing-collapse";
import {
  addressStreetKey,
  corroborationClusterSize,
  isPlaceholderPropertyRefNo,
  listingsCorroborateSameUnit,
  partitionByCorroboration,
} from "@/lib/listing-duplicate-corroboration";
import { resolveEstateAge } from "@/lib/listing-estate-age";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import {
  filterCollapsedListingSlices,
  countUnknownAgeIncluded,
} from "@/lib/listing-post-collapse-filters";
import {
  hasContradictoryAreas,
  resolvePricePerSaleableSqft,
  resolvePsfForAreaType,
} from "@/lib/listing-psf";
import { formatListingPrice } from "@/lib/listing-price-display";
import { isWeakOrPlaceholderPrice } from "@/lib/listing-price";
import { inferDistrictAndEstate } from "@/lib/district-inference";

function slice(
  partial: Partial<ReturnType<typeof toCollapseSlice>> &
    Pick<ReturnType<typeof toCollapseSlice>, "id" | "price">
) {
  return toCollapseSlice({
    id: partial.id,
    type: partial.type ?? "sale",
    sourceId: partial.sourceId ?? "28hse",
    estate: partial.estate ?? "偉華中心",
    saleableArea: partial.saleableArea ?? 740,
    grossArea: partial.grossArea ?? 980,
    propertyRefNo: partial.propertyRefNo ?? null,
    price: partial.price,
    priceDisplay:
      partial.priceDisplay ??
      (partial.price != null && partial.price > 0
        ? `售 $${partial.price / 10_000}萬`
        : ""),
    pricePerSaleableSqft: partial.pricePerSaleableSqft ?? null,
    pricePerGrossSqft: partial.pricePerGrossSqft ?? null,
    estateAge: partial.estateAge ?? null,
    title: partial.title ?? "偉華中心 高層",
    postedAt: partial.postedAt ?? new Date("2026-12-01"),
    sourceUpdatedAt: null,
    fetchedAt: partial.fetchedAt ?? new Date("2026-12-01"),
    metadata: partial.metadata ?? "{}",
    district: partial.district ?? "未知地區",
    description: partial.description ?? null,
    address: partial.address ?? null,
    tags: JSON.stringify(partial.tags ?? []),
  });
}

function duplicateGroupSlices(
  cheaper: ReturnType<typeof slice>,
  newerDisplayed: ReturnType<typeof slice>
) {
  const key = "sale|同苑|HS1234|500";
  assert.equal(
    `${cheaper.type}|${cheaper.estate}|${cheaper.propertyRefNo}|${cheaper.saleableArea}`,
    key
  );
  return [cheaper, newerDisplayed];
}

describe("weak price excludes psf for sort and filter", () => {
  it("sale rent-copy price does not produce saleable psf (4059585-style)", () => {
    const row = slice({
      id: "4059585",
      type: "sale",
      price: 60_000,
      priceDisplay: "租$60000",
      saleableArea: 1897,
      title: "放租$60000 放售$3000萬",
    });
    assert.equal(resolvePsfForAreaType(row, "saleable"), null);
    const neighbor = slice({
      id: "ok",
      price: 8_000_000,
      saleableArea: 500,
    });
    assert.ok(
      compareListingsForSort(row, neighbor, "psf_saleable_asc") > 0,
      "weak psf sorts after priced listing on asc"
    );
    assert.ok(
      compareListingsForSort(row, neighbor, "psf_saleable_desc") > 0,
      "weak psf sorts after priced listing on desc"
    );
  });

  it("rent placeholder $1 has no psf for asc sort (4083535-style)", () => {
    const row = slice({
      id: "4083535",
      type: "rent",
      price: 1,
      priceDisplay: "租$1",
      saleableArea: 400,
    });
    assert.equal(resolvePsfForAreaType(row, "saleable"), null);
    const priced = slice({
      id: "priced",
      type: "rent",
      price: 15_000,
      priceDisplay: "租$15000",
      saleableArea: 400,
    });
    assert.ok(compareListingsForSort(row, priced, "psf_saleable_asc") > 0);
  });

  it("maxPsf filter excludes weak-price listings that leaked via rent math", () => {
    const saleRentCopy = slice({
      id: "4059585",
      type: "sale",
      price: 60_000,
      priceDisplay: "租$60000",
      saleableArea: 1897,
    });
    const rentOne = slice({
      id: "4083535",
      type: "rent",
      price: 1,
      priceDisplay: "租$1",
      saleableArea: 400,
    });
    const okSale = slice({
      id: "ok-sale",
      price: 2_000_000,
      saleableArea: 800,
    });
    const okRent = slice({
      id: "ok-rent",
      type: "rent",
      price: 8_000,
      priceDisplay: "租$8000",
      saleableArea: 400,
    });
    assert.deepEqual(
      filterCollapsedListingSlices(
        [saleRentCopy, okSale],
        { maxPsf: 5000, psfAreaType: "saleable" }
      ).map((r) => r.id),
      ["ok-sale"]
    );
    assert.deepEqual(
      filterCollapsedListingSlices(
        [rentOne, okRent],
        { maxPsf: 25, psfAreaType: "saleable" }
      ).map((r) => r.id),
      ["ok-rent"]
    );
  });
});

describe("psf correctness", () => {
  it("prefers price divided by saleable over mismatched stored psf", () => {
    const psf = resolvePricePerSaleableSqft({
      type: "sale",
      price: 9_930_000,
      saleableArea: 740,
      grossArea: 998,
      pricePerSaleableSqft: 9938,
    });
    assert.equal(psf, Math.round(9_930_000 / 740));
  });

  it("flags contradictory areas", () => {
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
});

describe("placeholder ref detection", () => {
  it("flags W123456 and 003558 but not Novo CZG809 or 02938686", () => {
    assert.equal(isPlaceholderPropertyRefNo("W123456"), true);
    assert.equal(isPlaceholderPropertyRefNo("003558"), true);
    assert.equal(isPlaceholderPropertyRefNo("CZG809"), false);
    assert.equal(isPlaceholderPropertyRefNo("02938686"), false);
    assert.equal(isPlaceholderPropertyRefNo("B007218"), false);
  });
});

describe("placeholder or reused refs must not false-merge", () => {
  it("W123456: title area contradicts stored 1100 (4077923-style)", () => {
    const cheaper = slice({
      id: "3898172",
      estate: "黃埔花園",
      propertyRefNo: "W123456",
      saleableArea: 1100,
      grossArea: 1200,
      price: 21_000_000,
      title: "兩房 向海",
      address: "必嘉街123號",
    });
    const priceyTitle = slice({
      id: "4077923",
      estate: "海逸豪園",
      propertyRefNo: "W123456",
      saleableArea: 1100,
      grossArea: 1300,
      price: 43_000_000,
      title: "實用：2213呎 豪華裝修",
      address: "紅磡道88號",
    });
    assert.equal(collapseDuplicateListingSlices([cheaper, priceyTitle]).length, 2);
  });

  it("003558 rent: 彌敦道 vs 佐敦道 (4056461 / 4072172-style)", () => {
    const shared = {
      type: "rent" as const,
      propertyRefNo: "003558",
      saleableArea: 170,
      grossArea: 200,
      price: 12_000,
      priceDisplay: "租$12000",
    };
    const a = slice({
      id: "4056461",
      estate: "洋樓有電梯",
      title: "彌敦道精裝",
      address: "彌敦道200號",
      ...shared,
    });
    const b = slice({
      id: "4072172",
      estate: "唐樓冇電梯",
      title: "佐敦兩房",
      address: "佐敦道50號",
      ...shared,
    });
    assert.equal(collapseDuplicateListingSlices([a, b]).length, 2);
  });

  it("M300272086: price spread 6.3M vs 10.8M (4044600 / 4050436-style)", () => {
    const shared = {
      type: "sale" as const,
      propertyRefNo: "M300272086",
      saleableArea: 509,
      grossArea: 600,
    };
    const mid = slice({
      id: "4044600",
      estate: "村屋A",
      price: 6_300_000,
      title: "中層靚則",
      address: "荃灣道1號",
      ...shared,
    });
    const high = slice({
      id: "4050436",
      estate: "村屋B",
      price: 10_800_000,
      title: "獨立洋房",
      address: "荃灣道99號",
      ...shared,
    });
    assert.equal(collapseDuplicateListingSlices([mid, high]).length, 2);
  });

  it("W123456: different estates with corroborating facts still collapse per estate only", () => {
    const a = slice({
      id: "a1",
      estate: "偉華中心",
      propertyRefNo: "W123456",
      saleableArea: 500,
      price: 5_000_000,
      address: "沙田路1號",
    });
    const b = slice({
      id: "a2",
      estate: "偉華中心",
      propertyRefNo: "W123456",
      saleableArea: 500,
      price: 5_100_000,
      address: "沙田路1號",
      postedAt: new Date("2026-12-01"),
    });
    const c = slice({
      id: "b1",
      estate: "廣告標題另一帖",
      propertyRefNo: "W123456",
      saleableArea: 500,
      price: 5_200_000,
      address: "大埔道2號",
    });
    assert.equal(collapseDuplicateListingSlices([a, b, c]).length, 2);
  });
});

describe("corroboration clustering", () => {
  it("treats simplified and traditional street keys as the same address", () => {
    assert.equal(addressStreetKey("海晖道8号"), addressStreetKey("海暉道8號"));
    assert.equal(addressStreetKey("杨屋道1号"), addressStreetKey("楊屋道1號"));
    assert.equal(addressStreetKey("顺宁道83号"), addressStreetKey("順寧道83號"));
    assert.equal(addressStreetKey("科进路12号"), addressStreetKey("科進路12號"));
    assert.equal(addressStreetKey("协调道10号"), addressStreetKey("協調道10號"));
    assert.equal(addressStreetKey("承丰道15号"), addressStreetKey("承豐道15號"));
    assert.equal(addressStreetKey("海滨路88号"), addressStreetKey("海濱路88號"));
    assert.equal(
      addressStreetKey("湿地公园路9号"),
      addressStreetKey("濕地公園路9號")
    );
    assert.equal(
      addressStreetKey("湿地公园路1号"),
      addressStreetKey("濕地公園路1號")
    );
    assert.notEqual(addressStreetKey("文東路1號"), addressStreetKey("健東路2號"));
    assert.notEqual(addressStreetKey("河興街1-11號"), addressStreetKey("震寰路11號"));
    assert.notEqual(
      addressStreetKey("青山公路荃灣段620號"),
      addressStreetKey("青山公路荃灣段530-590號")
    );
    assert.notEqual(addressStreetKey("迎東路1號"), addressStreetKey("迎康街1號"));
    assert.equal(
      listingsCorroborateSameUnit(
        {
          type: "sale",
          estate: "A",
          saleableArea: 784,
          grossArea: 900,
          propertyRefNo: "CH67765312",
          address: "健东路2号",
          price: 5_000_000,
        },
        {
          type: "sale",
          estate: "B",
          saleableArea: 784,
          grossArea: 900,
          propertyRefNo: "CH67765312",
          address: "健東路2號",
          price: 5_100_000,
        }
      ),
      true
    );
    assert.equal(
      listingsCorroborateSameUnit(
        {
          type: "sale",
          estate: "A",
          saleableArea: 100,
          grossArea: 120,
          propertyRefNo: "CO87824602",
          address: "杨屋道1号",
          price: 5_000_000,
        },
        {
          type: "sale",
          estate: "B",
          saleableArea: 100,
          grossArea: 120,
          propertyRefNo: "CO87824602",
          address: "楊屋道1號",
          price: 5_050_000,
        }
      ),
      true
    );
    assert.equal(
      listingsCorroborateSameUnit(
        {
          type: "sale",
          estate: "A",
          saleableArea: 668,
          grossArea: 750,
          propertyRefNo: "X",
          address: "文東路1號",
          price: 5_000_000,
        },
        {
          type: "sale",
          estate: "B",
          saleableArea: 668,
          grossArea: 750,
          propertyRefNo: "X",
          address: "健東路2號",
          price: 5_000_000,
        }
      ),
      false
    );
  });

  it("collapses CXN228 wetland road simplified vs Hong Kong traditional", () => {
    const base = {
      type: "sale" as const,
      propertyRefNo: "CXN228",
      saleableArea: 432,
      grossArea: 500,
      price: 5_050_000,
      title: "第3期 7座 中層 A5室",
    };
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4133518",
          estate: "Est A",
          address: "濕地公園路9號",
          price: 5_080_000,
          priceDisplay: "售 $508萬",
          postedAt: new Date("2026-06-01"),
          ...base,
        }),
        slice({
          id: "4149421",
          estate: "广告标题",
          address: "湿地公园路9号",
          price: 5_050_000,
          priceDisplay: "售 $505萬",
          postedAt: new Date("2026-12-01"),
          ...base,
        }),
      ]).length,
      1
    );
  });

  it("collapses CO87824602 and MXA672 pairs that differ only in script", () => {
    const co = {
      type: "sale" as const,
      propertyRefNo: "CO87824602",
      saleableArea: 668,
      grossArea: 750,
      price: 6_200_000,
    };
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4056742",
          estate: "Est A",
          address: "楊屋道1號",
          postedAt: new Date("2026-01-01"),
          ...co,
        }),
        slice({
          id: "4089754",
          estate: "杨屋广告",
          address: "杨屋道1号",
          postedAt: new Date("2026-12-01"),
          ...co,
        }),
      ]).length,
      1
    );
    const mx = {
      type: "sale" as const,
      propertyRefNo: "MXA672",
      saleableArea: 318,
      grossArea: 400,
      price: 4_000_000,
    };
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4128096",
          estate: "A",
          address: "順寧道83號",
          ...mx,
        }),
        slice({
          id: "4141911",
          estate: "B",
          address: "顺宁道83号",
          postedAt: new Date("2026-12-01"),
          ...mx,
        }),
      ]).length,
      1
    );
  });

  it("merges transitive members when newest listing fails star-only corroboration", () => {
    const base = {
      type: "sale" as const,
      propertyRefNo: "M251909894",
      saleableArea: 564,
      grossArea: 620,
      price: 5_800_000,
    };
    const sameAddr = { address: "海暉道8號", grossArea: 620 };
    const older = ["4041846", "4043379", "4052607", "4055008"].map((id, i) =>
      slice({
        id,
        estate: `廣告標題${i}`,
        postedAt: new Date(`2026-0${i + 1}-01`),
        ...base,
        ...sameAddr,
      })
    );
    const newest = slice({
      id: "4062219",
      estate: "最新廣告",
      postedAt: new Date("2026-12-01"),
      ...base,
      address: "海晖道8号",
    });
    assert.equal(
      collapseDuplicateListingSlices([...older, newest]).length,
      1
    );
    assert.equal(
      partitionByCorroboration([...older, newest]).length,
      1
    );
  });

  it("corroborationClusterSize matches partition, not full ref bucket", () => {
    const base = {
      type: "sale" as const,
      propertyRefNo: "M300841471",
      saleableArea: 419,
      grossArea: 480,
      price: 4_500_000,
      address: "某道10號",
    };
    const members = ["4013800", "4024906", "4030834"].map((id) =>
      slice({ id, estate: `E-${id}`, ...base })
    );
    assert.equal(corroborationClusterSize(members[2]!, members), 3);
  });

  it("keeps two clusters when one outlier does not corroborate", () => {
    const base = {
      type: "sale" as const,
      propertyRefNo: "UGR982",
      saleableArea: 296,
      grossArea: 350,
      price: 4_000_000,
    };
    const a = slice({
      id: "a",
      estate: "E1",
      address: "青山道1號",
      postedAt: new Date("2026-01-01"),
      ...base,
    });
    const b = slice({
      id: "b",
      estate: "E2",
      address: "青山道1號",
      postedAt: new Date("2026-06-01"),
      ...base,
    });
    const outlier = slice({
      id: "c",
      estate: "E3",
      address: "大埔道99號",
      price: 9_000_000,
      postedAt: new Date("2026-12-01"),
      ...base,
    });
    assert.equal(collapseDuplicateListingSlices([a, b, outlier]).length, 2);
    assert.equal(corroborationClusterSize(a, [a, b, outlier]), 2);
    assert.equal(corroborationClusterSize(outlier, [a, b, outlier]), 1);
  });
});

describe("same-unit collapse across estate strings", () => {
  it("collapses duplicates sharing property ref and area (偉華中心 / M351932932)", () => {
    const base = {
      type: "sale" as const,
      propertyRefNo: "M351932932",
      saleableArea: 358,
      grossArea: 420,
      price: 4_800_000,
      address: "沙田路100號",
    };
    const a = slice({
      id: "4014321",
      estate: "偉華中心",
      ...base,
    });
    const b = slice({
      id: "4033114",
      estate: "超筍無敵市中心，即看即買，專業服務，縱享絲滑。",
      priceDisplay: "售 $480萬",
      postedAt: new Date("2026-11-01"),
      ...base,
    });
    const c = slice({
      id: "4059068",
      estate: "偉華中心 高層",
      price: 5_000_000,
      priceDisplay: "售 $500萬",
      postedAt: new Date("2026-12-15"),
      ...base,
    });
    const otherUnit = slice({
      id: "other",
      estate: "偉華中心",
      propertyRefNo: "M351932933",
      saleableArea: 358,
      price: 4_000_000,
    });
    const collapsed = collapseDuplicateListingSlices([a, b, c, otherUnit]);
    assert.equal(collapsed.length, 2);
    assert.equal(
      collapsed.find((r) => r.propertyRefNo === "M351932932")?.id,
      "4059068",
      "keeps newest duplicate as representative"
    );
  });

  it("Novo Land CZG809 (590 sqft) merges four estate texts to one card", () => {
    const shared = {
      type: "sale" as const,
      propertyRefNo: "CZG809",
      saleableArea: 590,
      grossArea: 680,
      price: 7_380_000,
      address: "屯門路1號",
    };
    const collapsed = collapseDuplicateListingSlices([
      slice({
        id: "4020422",
        estate: "「實盤可約」「蝕讓急走」絕不浪費",
        postedAt: new Date("2026-01-01"),
        ...shared,
      }),
      slice({
        id: "4126598",
        estate: "Novo Land",
        postedAt: new Date("2026-12-01"),
        ...shared,
      }),
      slice({
        id: "4057477",
        estate: "【VR實盤靚裝三房套廁】 中原N",
        postedAt: new Date("2026-06-01"),
        ...shared,
      }),
      slice({
        id: "4029696",
        estate: "驚喜價 $700萬頭 「實盤可約",
        ...shared,
      }),
    ]);
    assert.equal(collapsed.length, 1);
    assert.equal(collapsed[0].id, "4126598");
  });

  it("rent B007218 and E006300 merge cross-estate ad copy (啟岸)", () => {
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4092580",
          type: "rent",
          estate: "啟岸",
          propertyRefNo: "B007218",
          saleableArea: 196,
          grossArea: 230,
          price: 13_000,
          priceDisplay: "租$13,000",
          postedAt: new Date("2026-01-01"),
        }),
        slice({
          id: "4092754",
          type: "rent",
          estate: "【兩間分店就在啟岸】獨家筍盤",
          propertyRefNo: "B007218",
          saleableArea: 196,
          grossArea: 230,
          price: 13_000,
          priceDisplay: "租 $13,000",
          postedAt: new Date("2026-12-01"),
        }),
      ]).length,
      1
    );
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4127844",
          type: "rent",
          estate: "啟岸",
          propertyRefNo: "E006300",
          saleableArea: 277,
          grossArea: 320,
          price: 16_500,
          priceDisplay: "租$16,500",
        }),
        slice({
          id: "4093288",
          type: "rent",
          estate: "保證真實盤源·分行就係屋苑樓下",
          propertyRefNo: "E006300",
          saleableArea: 277,
          grossArea: 320,
          price: 16_000,
          priceDisplay: "租 $16,000",
          postedAt: new Date("2026-11-01"),
        }),
      ]).length,
      1
    );
  });

  it("rent 02938686 merges long numeric refs across estate text", () => {
    assert.equal(
      collapseDuplicateListingSlices([
        slice({
          id: "4140230",
          type: "rent",
          estate: "啟岸",
          propertyRefNo: "02938686",
          saleableArea: 268,
          grossArea: 300,
          price: 15_200,
          priceDisplay: "租$15,200",
          postedAt: new Date("2026-12-01"),
        }),
        slice({
          id: "4095712",
          type: "rent",
          estate: "早️傾傾[特筍]啟岸/半新樓",
          propertyRefNo: "02938686",
          saleableArea: 268,
          grossArea: 300,
          price: 15_500,
          priceDisplay: "租 $15,500",
        }),
      ]).length,
      1
    );
  });

  it("喜漾 MUZ387 cross-estate titles collapse when address and price align", () => {
    const shared = {
      type: "sale" as const,
      propertyRefNo: "MUZ387",
      saleableArea: 358,
      grossArea: 420,
      price: 7_500_000,
      address: "喜康路8號",
    };
    assert.equal(
      collapseDuplicateListingSlices([
        slice({ id: "4136052", estate: "喜漾", postedAt: new Date("2026-01-01"), ...shared }),
        slice({
          id: "4091247",
          estate: "喜漾 樓花筍盤",
          postedAt: new Date("2026-12-01"),
          ...shared,
        }),
      ]).length,
      1
    );
  });

  it("collapses rent same ref (啟岸 T22121102-style) to one row", () => {
    const shared = {
      type: "rent" as const,
      propertyRefNo: "T22121102",
      saleableArea: 520,
      grossArea: 600,
      price: 18_000,
      priceDisplay: "租$18000",
    };
    const cards = [
      slice({ id: "r1", estate: "啟岸", postedAt: new Date("2026-01-01"), ...shared }),
      slice({
        id: "r2",
        estate: "啟岸 海景兩房",
        postedAt: new Date("2026-06-01"),
        ...shared,
      }),
      slice({
        id: "r3",
        estate: "KA SHING COURT",
        postedAt: new Date("2026-12-01"),
        ...shared,
      }),
    ];
    assert.equal(collapseDuplicateListingSlices(cards).length, 1);
    assert.equal(collapseDuplicateListingSlices(cards)[0].id, "r3");
  });
});

describe("collapse then sort", () => {
  it("places group by displayed newest member, not best-sort sibling", () => {
    const cheapOld = slice({
      id: "cheap",
      estate: "同苑",
      propertyRefNo: "HS1234",
      saleableArea: 500,
      grossArea: 600,
      price: 5_600_000,
      address: "同苑街1號",
      postedAt: new Date("2026-01-01"),
    });
    const priceyNew = slice({
      id: "new",
      estate: "同苑",
      propertyRefNo: "HS1234",
      saleableArea: 500,
      grossArea: 600,
      price: 8_000_000,
      priceDisplay: "售 $800萬",
      address: "同苑街1號",
      postedAt: new Date("2026-12-01"),
    });
    const fixedSingle = sortCollapseSlices(
      collapseDuplicateListingSlices(duplicateGroupSlices(cheapOld, priceyNew)),
      "psf_saleable_asc"
    );
    assert.equal(fixedSingle.length, 1);
    assert.equal(fixedSingle[0].id, "new");

    const neighbor = slice({
      id: "neighbor",
      price: 6_000_000,
      saleableArea: 500,
      grossArea: 600,
      postedAt: new Date("2026-06-01"),
    });
    const inputs = [cheapOld, neighbor, priceyNew];
    const buggyList = collapseDuplicateListingSlices(
      sortCollapseSlices(inputs, "psf_saleable_asc")
    );
    const fixedList = sortCollapseSlices(
      collapseDuplicateListingSlices(inputs),
      "psf_saleable_asc"
    );
    const psfSeq = (rows: typeof fixedList) =>
      rows.map((r) => resolvePsfForAreaType(r, "saleable")!);
    const fixedPsfs = psfSeq(fixedList);
    for (let i = 0; i < fixedPsfs.length - 1; i++) {
      assert.ok(fixedPsfs[i] <= fixedPsfs[i + 1]);
    }
    assert.equal(
      resolvePsfForAreaType(fixedList[fixedList.length - 1], "saleable"),
      resolvePsfForAreaType(priceyNew, "saleable"),
      "collapsed row uses newest group member for sort/display"
    );
    assert.ok(
      buggyList.length >= fixedList.length - 1,
      "sort-then-collapse may not match collapse-then-sort ordering"
    );
  });

  it("weak price on displayed card sorts after priced neighbors", () => {
    const priced = slice({
      id: "priced",
      estate: "同苑",
      propertyRefNo: "HS9999",
      saleableArea: 400,
      grossArea: 500,
      price: 10_500_000,
      address: "同苑街2號",
      postedAt: new Date("2026-06-01"),
    });
    const face議New = slice({
      id: "face",
      estate: "同苑",
      propertyRefNo: "HS9999",
      saleableArea: 400,
      grossArea: 500,
      price: null,
      priceDisplay: "價格面議",
      address: "同苑街2號",
      postedAt: new Date("2026-12-01"),
    });
    const mid = sortCollapseSlices(
      collapseDuplicateListingSlices([
        priced,
        face議New,
        slice({
          id: "cheap",
          price: 6_000_000,
          saleableArea: 800,
          grossArea: 900,
        }),
      ]),
      "price_asc"
    );
    assert.equal(mid[mid.length - 1].id, "face");
  });
});

describe("sorting after collapse", () => {
  it("orders by saleable psf ascending", () => {
    const low = slice({
      id: "low",
      price: 5_000_000,
      saleableArea: 1000,
      grossArea: 1200,
      pricePerSaleableSqft: 99999,
      postedAt: new Date("2026-12-20"),
    });
    const high = slice({
      id: "high",
      price: 10_000_000,
      saleableArea: 400,
      grossArea: 500,
      pricePerSaleableSqft: 1000,
      postedAt: new Date("2026-12-19"),
    });
    const sorted = [high, low].sort((a, b) =>
      compareListingsForCollapseSort(a, b, "psf_saleable_asc")
    );
    assert.equal(sorted[0].id, "low");
  });

  it("puts missing price last on price_asc", () => {
    const zero = slice({
      id: "z",
      price: 0,
      priceDisplay: "",
    });
    const real = slice({ id: "r", price: 3_000_000 });
    assert.ok(
      compareListingsForSort(zero, real, "price_asc") > 0
    );
  });
});

describe("age filter keeps unknown", () => {
  it("includes rows with null age and counts them", () => {
    const rows = [
      slice({ id: "a", estateAge: null, title: "某盤" }),
      slice({ id: "b", estateAge: 10, title: "某盤" }),
      slice({ id: "c", estateAge: 50, title: "某盤" }),
    ];
    const filtered = filterCollapsedListingSlices(rows, { maxAge: 41 });
    assert.equal(filtered.some((r) => r.id === "a"), true);
    assert.equal(filtered.some((r) => r.id === "b"), true);
    assert.equal(filtered.some((r) => r.id === "c"), false);
    assert.equal(
      countUnknownAgeIncluded(filtered, { maxAge: 41 }),
      1
    );
  });

  it("uses title age hint when stored age is wrong", () => {
    assert.equal(
      resolveEstateAge({
        estateAge: 5,
        title: "欣榮花園 28年屋苑 兩房",
      }),
      28
    );
  });
});

describe("price zero treated as missing", () => {
  it("marks zero as weak and formats label", () => {
    assert.ok(isWeakOrPlaceholderPrice("sale", 0, "售 $0"));
    assert.equal(
      formatListingPrice("sale", 0, "售 $0"),
      "價格未提供"
    );
  });
});

describe("mtr walk from poi metadata", () => {
  it("takes shortest hk mtr station walk", () => {
    assert.equal(
      nearestMtrWalkMinutesFromPois([
        { category: "交通", name: "港鐵黃埔站", walkTime: "8 分鐘" },
        { category: "交通", name: "地鐵旺角站", walkTime: "5 分鐘" },
      ]),
      5
    );
  });
});

describe("district inference from agent-style title", () => {
  it("fills district when exactly one trusted mention in address", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "最新三房 連車位",
      address: "將軍澳 康城路1號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "將軍澳");
  });

  it("fills district and estate from title head pair", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "大圍 海福花園 2房",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "大圍");
    assert.equal(r.estate, "海福花園");
  });

  it("fills estate from leading name in title", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "偉華中心 高層 兩房",
      address: "沙田",
      metadata: {},
      tags: [],
    });
    assert.equal(r.estate, "偉華中心");
  });

  it("does not assign district from agent 專營 service-area copy in description", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "昇御門 三房",
      address: "漆咸道北388號",
      description:
        "團隊-尊營 東九龍 啟德 / 分行位置：啟德一號15號鋪，專營全港一手樓盤",
      metadata: {},
      tags: [],
    });
    assert.ok(r.district == null || r.district === "未知地區");
  });

  it("does not assign 九龍站 from bus-route lists in description", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "珀麗灣",
      title: "珀麗灣 兩房",
      address: "珀麗路8號 馬灣",
      description:
        "巴士路線：230R 九龍站 - (馬灣挪亞方舟) 332 荃灣綫",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "九龍站");
    assert.equal(r.district, "馬灣");
  });

  it("uses address 洪水橋 over agent 屯門/洪水橋 slash copy", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房 向南",
      address: "洪水橋洪順路18號",
      description: "專營全港一手樓盤 及 屯門/洪水橋二手樓盤",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "洪水橋");
  });

  it("does not assign 荃灣 from 主營 agent copy when address is 沙田", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房 靚裝",
      address: "車公廟路18號 沙田",
      description: "主營荃灣及葵涌區精選樓盤",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "沙田");
  });

  it("does not assign 觀塘 from commute life-circle marketing copy", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "雲疊花園",
      title: "雲疊花園 2房",
      address: "田心街30號 沙田",
      description:
        "香港島/觀塘/羅湖 > 45分鐘內的生活圈，交通四通八達",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "觀塘");
    assert.equal(r.district, "沙田");
  });

  it("prefers title 九龍站 over commute mention of 中環", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "擎天半島",
      title: "九龍站｜擎天半島 4房",
      address: "柯士甸道西1號",
      description: "前往中環核心區只需約15分鐘",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "九龍站");
  });

  it("still resolves 啟德 when title and address support it", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "啟德 沐泰街11號 2房",
      address: "沐泰街11號",
      description: "專營九龍東，歡迎查詢",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "啟德");
  });

  it("does not treat 太子道東 as district 太子", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "譽·港灣",
      title: "譽·港灣 2房",
      address: "太子道東638號 (新蒲崗)",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "新蒲崗");
  });

  it("does not treat 銅鑼灣山路 as district 銅鑼灣", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "銅鑼灣山路12號 沙田",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "銅鑼灣");
    assert.equal(r.district, "沙田");
  });

  it("does not treat 大埔道 as district 大埔", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "大埔道99號 深水埗",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "深水埗");
  });

  it("prefers 洪水橋段 over 元朗 in highway address", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "4房",
      address: "元朗青山公路洪水橋段600號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "洪水橋");
  });

  it("uses 大圍段 on 大埔公路 instead of 大埔", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "大埔公路－大圍段18號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "大圍");
  });

  it("does not treat 天后廟道 as district 天后", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "天后廟道8號 北角",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "天后");
    assert.equal(r.district, "北角");
  });

  it("does not treat 啟德道 as district 啟德", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "啟德道55號 九龍城",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "啟德");
    assert.equal(r.district, "九龍城");
  });

  it("does not treat 太子道西 as district 太子", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "太子道西313號 何文田",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "何文田");
  });

  it("rejects 灣仔 stock title when address is 北角 英皇道", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "灣仔最新特平出租，1睇即中",
      address: "英皇道450號 北角",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "灣仔");
    assert.equal(r.district, "北角");
  });

  it("rejects 土瓜灣 marketing title when address is 啟德", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "土瓜灣一次過睇",
      address: "承豐道19號 啟德",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "啟德");
  });

  it("rejects 青衣 estate name in title when address is 葵芳", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "薈藍",
      title: "青衣薈藍兩房",
      address: "興芳路208號 葵芳",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "青衣");
    assert.equal(r.district, "葵芳");
  });

  it("rejects 中環 audience phrase when address is 灣仔", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "中環金鐘專才首選|優質太古地產灣仔租盤",
      address: "永豐街18號 灣仔",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "中環");
    assert.equal(r.district, "灣仔");
  });

  it("resolves 油塘 from title with 景觀開揚", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "油塘景觀開揚 2房",
      address: "高超道29號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "油塘");
  });

  it("resolves district from property description naming estate", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "朗譽",
      title: "兩房出租",
      address: "高超道29號",
      description: "油塘朗譽全新裝修，景觀開揚",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "油塘");
  });

  it("keeps district on same-district road names (康城路, 荔枝角道)", () => {
    assert.equal(
      inferDistrictAndEstate({
        district: "未知地區",
        estate: "未知屋苑",
        title: "2房",
        address: "康城路1號",
        metadata: {},
        tags: [],
      }).district,
      "康城"
    );
    assert.equal(
      inferDistrictAndEstate({
        district: "未知地區",
        estate: "未知屋苑",
        title: "2房",
        address: "荔枝角道100號",
        metadata: {},
        tags: [],
      }).district,
      "荔枝角"
    );
  });

  it("rejects 筍價 template titles when address names another area", () => {
    assert.equal(
      inferDistrictAndEstate({
        district: "未知地區",
        estate: "未知屋苑",
        title: "銅鑼灣筍價兩房單位",
        address: "馬寶道12號",
        metadata: {},
        tags: [],
      }).district,
      "北角"
    );
    assert.equal(
      inferDistrictAndEstate({
        district: "未知地區",
        estate: "未知屋苑",
        title: "灣仔筍價靚裝修一房單位",
        address: "英皇道100號",
        metadata: {},
        tags: [],
      }).district,
      "北角"
    );
    assert.equal(
      inferDistrictAndEstate({
        district: "未知地區",
        estate: "未知屋苑",
        title: "北角豪裝筍價3房單位",
        address: "軒尼詩道200號",
        metadata: {},
        tags: [],
      }).district,
      "灣仔"
    );
  });

  it("rejects 上水唐樓 title when address is 銅鑼灣道", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "上水唐樓",
      address: "銅鑼灣道18號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "銅鑼灣");
  });

  it("restores district from property description via combined mention (灏景灣)", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "全青衣同類最低叫價！灝景灣",
      address: "青敬路33號",
      description: "灝景灣大三房，望海，歡迎約睇",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "青衣");
  });

  it("resolves 東涌 from description when address is street-only", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房 向海",
      address: "健東路11號",
      description: "東涌市中心靚裝，交通方便",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "東涌");
    assert.equal(r.source, "singleDistrictMention");
  });

  it("resolves 沙田 from description for 第一城 area street address", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "得榮街8號",
      description: "沙田第一城優質單位，歡迎約睇",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "沙田");
  });

  it("resolves 荃灣 from description when address is 大河道 without district token", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "大河道17號",
      description: "荃灣海濱花園附近，環境清幽",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "荃灣");
  });

  it("does not infer 南昌 from bus-route chain in description at 珀麗路 馬灣", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "珀麗灣",
      title: "珀麗灣兩房",
      address: "珀麗路8號 馬灣",
      description: "巴士路線：230R 九龍站 - 尖東 - 南昌 - (馬灣挪亞方舟)",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "南昌");
    assert.equal(r.district, "馬灣");
  });

  it("does not infer 奧運 from agent 奧運主區 copy", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "深旺道28號 南昌",
      description: "本公司專營奧運主區租賃，歡迎查詢",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "奧運");
    assert.equal(r.district, "南昌");
  });

  it("does not infer 太子 from agent branch line in description", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "順寧道501號 長沙灣",
      description: "分行地址：太子道西108號旺利商業大廈地下",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
  });

  it("listing 4038388: 順寧道 uses 長沙灣 not 太子 from branch 太子站 copy", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "順寧道501-511號",
      description: "歡迎預約，分行界限街43號，近太子站A出口",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "長沙灣");
  });

  it("listing 4102769: 君柏 at 亞皆老街 stays off 尖沙咀 校網 label", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "君柏",
      title: "3房",
      address: "亞皆老街204號",
      description: "小學31校網（尖沙咀），鄰近旺角",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "尖沙咀");
  });

  it("listing 4086190: 月華街 觀塘 not 太子 from 主要代理區域 list", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "月華街50號",
      description: "本公司主要代理區域：九龍塘、何文田、太子、深水埗",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "觀塘");
  });

  it("listing 4073011: 海壇街 not 太子 from service-area list", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "海壇街201號",
      description: "主要代理區域 長沙灣、深水埗、太子",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "深水埗");
  });

  it("listing 2287151: 德輔道西 not 銅鑼灣 from 銅鑼灣套房 title", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "銅鑼灣套房",
      address: "德輔道西120號",
      description: "近香港大學，11校網（中西區）",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "銅鑼灣");
    assert.equal(r.district, "西營盤");
  });

  it("listing 2287151: 德輔道西 without number must not use 銅鑼灣套房 title", () => {
    const marketing = "銅鑼灣套房交通生活便利，地鐡站一分鐘";
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: marketing,
      title: marketing,
      address: "德輔道西",
      description: "近香港大學",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "銅鑼灣");
    assert.equal(r.district, "西營盤");
  });

  it("listing 4065886: 德輔道西224 is 西營盤 not 堅尼地城", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房",
      address: "德輔道西224-226號",
      description: "近西營盤站，交通方便",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "西營盤");
    assert.notEqual(r.district, "堅尼地城");
  });

  it("listing 4030271: 德輔道西328 maps to 石塘咀", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "德輔道西328號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "石塘咀");
  });

  it("resolves 啟德 from 沐泰街 address without title district", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "2房向海",
      address: "沐泰街8號",
      description: "靚裝修，歡迎約睇",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "啟德");
  });

  it("listing 4073227: 恆安街 觀塘 not 啟德 from market commentary", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "觀塘 2房",
      address: "恆安街18號",
      description: "啟德樓市的整體特色與優勢令人留意，歡迎約睇",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "啟德");
    assert.equal(r.district, "觀塘");
  });

  it("listing 4012824: 創新路 resolves 白石角", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "創新路18號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "白石角");
  });

  it("maps 堡壘街 to 炮台山 not 大角咀", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "灣仔筍價靚裝修一房單位",
      address: "堡壘街3號",
      metadata: {},
      tags: [],
    });
    assert.equal(r.district, "炮台山");
  });

  it("keeps 何文田 on 太子道西 when address names the area", () => {
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "未知屋苑",
      title: "3房",
      address: "太子道西377號 何文田",
      metadata: {},
      tags: [],
    });
    assert.notEqual(r.district, "太子");
    assert.equal(r.district, "何文田");
  });

  it("uses estate histogram when estate is stored", () => {
    const hints = new Map([["新峰花園", "大埔"]]);
    const r = inferDistrictAndEstate({
      district: "未知地區",
      estate: "新峰花園",
      title: "3房",
      address: "馬窩路12號",
      metadata: {},
      tags: [],
      estateDistrictHints: hints,
    });
    assert.equal(r.district, "大埔");
  });
});

describe("houseasy_user listing source rank", () => {
  const USER = "houseasy_user" as const;

  it("latest: user listing ranks before newer synced listing", () => {
    const user = slice({
      id: "user-old",
      sourceId: USER,
      postedAt: new Date("2020-01-01"),
    });
    const synced = slice({
      id: "h28-new",
      sourceId: "28hse",
      postedAt: new Date("2026-12-20"),
    });
    const sorted = sortCollapseSlices([synced, user], "latest");
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["user-old", "h28-new"]
    );
  });

  it("price_asc: cheaper synced listing stays before user listing", () => {
    const user = slice({
      id: "user-high",
      sourceId: USER,
      price: 8_000_000,
      priceDisplay: "售 $800萬",
    });
    const synced = slice({
      id: "h28-low",
      sourceId: "28hse",
      price: 5_000_000,
      priceDisplay: "售 $500萬",
    });
    const sorted = sortCollapseSlices([user, synced], "price_asc");
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["h28-low", "user-high"]
    );
  });

  it("price_asc: user listing ranks before synced when price ties", () => {
    const user = slice({
      id: "user-tie",
      sourceId: USER,
      price: 6_000_000,
      priceDisplay: "售 $600萬",
      postedAt: new Date("2020-01-01"),
    });
    const synced = slice({
      id: "h28-tie",
      sourceId: "28hse",
      price: 6_000_000,
      priceDisplay: "售 $600萬",
      postedAt: new Date("2026-12-20"),
    });
    const sorted = sortCollapseSlices([synced, user], "price_asc");
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["user-tie", "h28-tie"]
    );
  });

  it("filters: source filter leaves only user listings in sorted results", () => {
    const rows = [
      slice({ id: "a", sourceId: "28hse" }),
      slice({ id: "b", sourceId: USER }),
      slice({ id: "c", sourceId: "squarefoot" }),
    ];
    const onlyUser = rows.filter((r) => r.sourceId === USER);
    const sorted = sortCollapseSlices(onlyUser, "latest");
    assert.deepEqual(
      sorted.map((r) => r.id),
      ["b"]
    );
  });

  it("pagination: user listings always precede synced in global order", () => {
    const synced = Array.from({ length: 25 }, (_, i) =>
      slice({
        id: `sync-${i}`,
        sourceId: "28hse",
        postedAt: new Date(2026, 11, 1 + i),
      })
    );
    const users = [
      slice({
        id: "user-1",
        sourceId: USER,
        postedAt: new Date(2018, 0, 1),
      }),
      slice({
        id: "user-2",
        sourceId: USER,
        postedAt: new Date(2019, 0, 1),
      }),
    ];
    const sorted = sortCollapseSlices([...synced, ...users], "latest");
    const pageSize = 20;
    const page2 = sorted.slice(pageSize, pageSize * 2);

    const userIdx = sorted
      .map((r, i) => (r.sourceId === USER ? i : -1))
      .filter((i) => i >= 0);
    const syncedIdx = sorted
      .map((r, i) => (r.sourceId !== USER ? i : -1))
      .filter((i) => i >= 0);
    const maxUserIdx = Math.max(...userIdx);
    const minSyncedIdx = Math.min(...syncedIdx);
    assert.ok(maxUserIdx < minSyncedIdx, "every user listing must precede every synced listing");
    assert.ok(!page2.some((r) => r.sourceId === USER));
  });
});