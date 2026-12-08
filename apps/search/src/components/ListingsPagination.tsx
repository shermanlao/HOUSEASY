import Link from "next/link";
import {
  clampListingPage,
  getPaginationItems,
} from "@/lib/listings-pagination";
import {
  serializeListingSearchParams,
  type ListingFilters,
} from "@/lib/listing-filters-shared";

interface ListingsPaginationProps {
  filters: ListingFilters;
  page: number;
  totalPages: number;
}

function buildPageHref(filters: ListingFilters, page: number): string {
  const params = serializeListingSearchParams({ ...filters, page });
  const query = params.toString();
  return query ? `/listings?${query}` : "/listings";
}

const navBtnClass =
  "inline-flex min-w-[5.5rem] items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40";

export function ListingsPagination({
  filters,
  page,
  totalPages,
}: ListingsPaginationProps) {
  if (totalPages <= 1) return null;

  const currentPage = clampListingPage(page, totalPages);
  const items = getPaginationItems(currentPage, totalPages);
  const prevHref = buildPageHref(filters, currentPage - 1);
  const nextHref = buildPageHref(filters, currentPage + 1);

  return (
    <nav
      className="rounded-xl border border-slate-200 bg-white px-3 py-3 sm:px-4"
      aria-label="樓盤列表分頁"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center justify-between gap-2 sm:justify-start">
          {currentPage > 1 ? (
            <Link href={prevHref} className={navBtnClass}>
              上一頁
            </Link>
          ) : (
            <span className={navBtnClass} aria-disabled="true">
              上一頁
            </span>
          )}

          <p className="text-sm font-medium text-slate-600 sm:hidden">
            第 {currentPage} / {totalPages} 頁
          </p>

          {currentPage < totalPages ? (
            <Link href={nextHref} className={navBtnClass}>
              下一頁
            </Link>
          ) : (
            <span className={navBtnClass} aria-disabled="true">
              下一頁
            </span>
          )}
        </div>

        <ol className="flex max-w-full list-none items-center justify-center gap-1 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {items.map((item, index) => {
            if (item === "ellipsis") {
              return (
                <li
                  key={`ellipsis-${index}`}
                  className="px-1 text-sm text-slate-400"
                  aria-hidden
                >
                  …
                </li>
              );
            }

            const isActive = item === currentPage;
            return (
              <li key={item}>
                {isActive ? (
                  <span
                    className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg bg-slate-900 px-2 text-sm font-semibold text-white"
                    aria-current="page"
                  >
                    {item}
                  </span>
                ) : (
                  <Link
                    href={buildPageHref(filters, item)}
                    className="inline-flex h-9 min-w-9 items-center justify-center rounded-lg border border-slate-200 px-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    {item}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>

        <p className="hidden text-center text-sm text-slate-500 sm:block sm:min-w-[7rem] sm:text-right">
          第 {currentPage} / {totalPages} 頁
        </p>
      </div>
    </nav>
  );
}