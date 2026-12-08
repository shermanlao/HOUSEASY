import Link from "next/link";
import { Suspense } from "react";
import { CoverageNotice } from "@/components/CoverageNotice";
import { ListingFilters } from "@/components/ListingFilters";
import { PropertyCard } from "@/components/PropertyCard";
import { parseListingSearchParams } from "@/lib/listing-filters-shared";
import { getDistinctDistricts, getListings } from "@/lib/queries";

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function ListingsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const filters = parseListingSearchParams(params);
  const districtOptions = await getDistinctDistricts(filters.region);
  const result = await getListings(filters);

  const paginationParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key === "page") continue;
    if (typeof value === "string") paginationParams.set(key, value);
    else if (Array.isArray(value) && value[0]) paginationParams.set(key, value[0]);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">搵樓</h1>
        <p className="mt-2 text-slate-600">
          搜尋 28Hse 及 Squarefoot 合規開放來源樓盤 · 支援包含/排除篩選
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
          沒有符合條件的樓盤。請調整篩選條件，或執行{" "}
          <code className="rounded bg-slate-100 px-1">npm run db:seed</code>{" "}
          載入測試資料。
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((listing) => (
            <PropertyCard key={listing.id} {...listing} />
          ))}
        </div>
      )}

      {result.totalPages > 1 && (
        <div className="flex justify-center gap-2">
          {result.page > 1 && (
            <Link
              href={`/listings?${(() => {
                const p = new URLSearchParams(paginationParams);
                p.set("page", String(result.page - 1));
                return p.toString();
              })()}`}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
            >
              上一頁
            </Link>
          )}
          {result.page < result.totalPages && (
            <Link
              href={`/listings?${(() => {
                const p = new URLSearchParams(paginationParams);
                p.set("page", String(result.page + 1));
                return p.toString();
              })()}`}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50"
            >
              下一頁
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
