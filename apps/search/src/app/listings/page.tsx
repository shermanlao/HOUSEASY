import { Suspense } from "react";
import { CoverageNotice } from "@/components/CoverageNotice";
import { ListingFilters } from "@/components/ListingFilters";
import { ListingsPagination } from "@/components/ListingsPagination";
import { PropertyCard } from "@/components/PropertyCard";
import {
  parseListingSearchParams,
  serializeListingSearchParams,
} from "@/lib/listing-filters-shared";
import { getDistinctDistricts, getListings } from "@/lib/queries";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ListingsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const filters = parseListingSearchParams(params);
  const districtOptions = await getDistinctDistricts();
  const result = await getListings(filters);
  const returnParams = serializeListingSearchParams({
    ...filters,
    page: result.page,
  });
  const listingsReturnQuery = returnParams.toString()
    ? `return=${encodeURIComponent(returnParams.toString())}`
    : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">搵樓</h1>
        <p className="mt-2 text-slate-600">
          搜尋 28Hse、Squarefoot 及用戶刊登的樓盤 · 支援包含／排除篩選 ·{" "}
          <a href="/post" className="text-blue-600 hover:underline">
            免費放盤
          </a>
        </p>
      </div>

      <CoverageNotice />

      <Suspense fallback={<div className="h-24 animate-pulse rounded-xl bg-slate-100" />}>
        <ListingFilters districtOptions={districtOptions} />
      </Suspense>

      <p className="text-sm text-slate-500">
        共 {result.total} 個結果（第 {result.page} / {result.totalPages || 1} 頁）
      </p>

      {result.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
          沒有符合條件的樓盤，請嘗試放寬篩選條件或改用其他關鍵字搜尋。
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
        filters={{ ...filters, page: result.page }}
        page={result.page}
        totalPages={result.totalPages}
      />
    </div>
  );
}
