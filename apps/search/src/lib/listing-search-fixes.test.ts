import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { compareListingsForSort } from "@/lib/listing-filter-query";
import { compareListingsForCollapseSort, toCollapseSlice } from "@/lib/listing-collapse";
import { resolveEstateAge } from "@/lib/listing-estate-age";
import { nearestMtrWalkMinutesFromPois } from "@/lib/listing-mtr-walk";
import {
  filterCollapsedListingSlices,
  countUnknownAgeIncluded,
} from "@/lib/listing-post-collapse-filters";
import {
  hasContradictoryAreas,
  resolvePricePerSaleableSqft,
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
    sourceId: "28hse",
    estate: partial.estate ?? "偉華中心",
    saleableArea: partial.saleableArea ?? 740,
    grossArea: partial.grossArea ?? 980,
    propertyRefNo: null,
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
  });
}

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
});