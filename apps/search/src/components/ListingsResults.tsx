"use client";

import { useEffect, useMemo, useState } from "react";
import { PropertyCard } from "@/components/PropertyCard";
import { ListingsPagination } from "@/components/ListingsPagination";
import { ListingSortSelect } from "@/components/ListingSortSelect";
import type { ListingFilters } from "@/lib/listing-filters-shared";

type ListingsQueryResult = Awaited<ReturnType<typeof getListings>>;
import { getListings } from "@/lib/queries";
import {
  parseListingSearchParams,
  serializeListingSearchParams,
} from "@/lib/listing-filters-shared";
import { readViewedListings } from "@/lib/listing-viewed-storage";

interface ListingsResultsProps {
  filters: ListingFilters;
  initialResult?: ListingsQueryResult;
  listingsReturnQuery: string;
}

export function ListingsResults({
  filters,
  initialResult,
  listingsReturnQuery,
}: ListingsResultsProps) {
  const filterKey = useMemo(
    () => serializeListingSearchParams(filters).toString(),
    [filters]
  );
  const requestFilters = useMemo(
    () => parseListingSearchParams(new URLSearchParams(filterKey)),
    [filterKey]
  );
  const hideViewed = Boolean(requestFilters.hideViewed);

  const [result, setResult] = useState<ListingsQueryResult | undefined>(
    hideViewed ? undefined : initialResult
  );
  const [loading, setLoading] = useState(hideViewed);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hideViewed) {
      setResult(initialResult);
      setLoading(false);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const viewed = readViewedListings();
    fetch("/api/listings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
        filterKey,
        viewed: {
          listingIds: viewed.listingIds,
          duplicateKeys: viewed.duplicateKeys,
        },
      }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("load failed");
        return res.json() as Promise<ListingsQueryResult>;
      })
      .then((data) => {
        if (!cancelled) setResult(data);
      })
      .catch(() => {
        if (!cancelled) setError("無法套用「隱藏已睇樓盤」，請重新整理。");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [hideViewed, filterKey, initialResult, requestFilters]);

  if (loading || !result) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-500">載入結果…</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl bg-slate-100"
            />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        {error}
      </div>
    );
  }

  const paginationFilters = { ...filters, page: result.page };

  const countLine = (
    <>
      共 {result.total} 個結果（第 {result.page} / {result.totalPages || 1} 頁）
      {hideViewed && result.hideViewedHiddenCount ? (
        <span className="text-slate-400">
          {" "}
          · 已隱藏 {result.hideViewedHiddenCount} 個已睇樓盤
        </span>
      ) : null}
      {result.ageFilterUnknownIncluded != null &&
      result.ageFilterUnknownIncluded > 0 ? (
        <span className="text-slate-400">
          {" "}
          · 含 {result.ageFilterUnknownIncluded} 個樓齡未明盤
        </span>
      ) : null}
    </>
  );

  return (
  <>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-slate-500">{countLine}</p>
        <ListingSortSelect className="hidden lg:flex" />
      </div>

      {result.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          {hideViewed
            ? "沒有未睇過的樓盤符合條件，可關閉「隱藏已睇樓盤」或放寬其他篩選。"
            : "沒有符合條件的樓盤，請嘗試放寬篩選條件或改用其他關鍵字搜尋。"}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-2">
          {result.items.map((listing) => (
            <PropertyCard
              key={listing.id}
              {...listing}
              listingsReturnQuery={listingsReturnQuery}
              duplicateGroupSize={listing.duplicateGroupSize}
            />
          ))}
        </div>
      )}

      <ListingsPagination
        filters={paginationFilters}
        page={result.page}
        totalPages={result.totalPages}
      />
    </>
  );
}