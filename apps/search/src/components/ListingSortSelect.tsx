"use client";

import { useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  getSortOptions,
  parseListingSearchParams,
  serializeListingSearchParams,
  type ListingFilters,
} from "@/lib/listing-filters-shared";

interface ListingSortSelectProps {
  className?: string;
  labelClassName?: string;
}

export function ListingSortSelect({
  className = "",
  labelClassName = "text-sm font-medium text-slate-700",
}: ListingSortSelectProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const applied = useMemo(
    () => parseListingSearchParams(searchParams),
    [searchParams]
  );
  const sortOptions = getSortOptions();

  const commitSort = useCallback(
    (sort: ListingFilters["sort"]) => {
      const params = serializeListingSearchParams({
        ...applied,
        sort,
        page: 1,
      });
      const query = params.toString();
      router.push(query ? `/listings?${query}` : "/listings", { scroll: false });
    },
    [applied, router]
  );

  return (
    <label className={`flex items-center gap-2 ${className}`}>
      <span className={labelClassName}>排序</span>
      <select
        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        value={applied.sort ?? "latest"}
        onChange={(e) =>
          commitSort(e.target.value as ListingFilters["sort"])
        }
      >
        {sortOptions.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </label>
  );
}