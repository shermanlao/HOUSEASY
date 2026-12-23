import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { describe, it } from "node:test";
import {
  collapseDuplicateListingSlices,
  toCollapseSlice,
} from "@/lib/listing-collapse";

function slice(id: string, estate: string, ref: string) {
  return toCollapseSlice({
    id,
    type: "sale",
    sourceId: "28hse",
    estate,
    saleableArea: 500,
    grossArea: 600,
    propertyRefNo: ref,
    price: 5_000_000,
    priceDisplay: "售 $500萬",
    estateAge: null,
    title: "測試",
    postedAt: new Date("2026-12-01"),
    sourceUpdatedAt: null,
    fetchedAt: new Date("2026-12-01"),
    metadata: "{}",
    district: "沙田",
    description: null,
    address: "同苑街1號",
    tags: "[]",
  });
}

describe("listing collapse performance", () => {
  it("first pass stays linear for many distinct estate-scoped keys", () => {
    const n = 4_000;
    const items = Array.from({ length: n }, (_, i) =>
      slice(String(i), `屋苑${i}`, `MREF${i}`)
    );
    const t0 = performance.now();
    const out = collapseDuplicateListingSlices(items);
    const ms = performance.now() - t0;
    assert.equal(out.length, n);
    assert.ok(
      ms < 2_000,
      `expected linear first pass, got ${ms.toFixed(0)}ms for ${n} rows`
    );
  });
});