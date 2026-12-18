import { Suspense } from "react";
import { CoverageNotice } from "@/components/CoverageNotice";
import { ListingFilters } from "@/components/ListingFilters";
import { ListingsResults } from "@/components/ListingsResults";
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
  const hideViewed = Boolean(filters.hideViewed);
  const initialResult = hideViewed ? undefined : await getListings(filters);
  const pageForReturn = hideViewed ? filters.page ?? 1 : initialResult?.page ?? 1;
  const returnParams = serializeListingSearchParams({
    ...filters,
    page: pageForReturn,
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

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <Suspense
          fallback={
            <div className="h-24 w-full animate-pulse rounded-xl bg-slate-100 lg:h-[480px] lg:w-[300px]" />
          }
        >
          <ListingFilters districtOptions={districtOptions} />
        </Suspense>

        <div className="min-w-0 flex-1">
          <ListingsResults
            filters={filters}
            initialResult={initialResult}
            listingsReturnQuery={listingsReturnQuery}
          />
        </div>
      </div>
    </div>
  );
}