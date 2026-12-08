"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ActiveFilterPills,
  buildActiveFilterItems,
} from "./ActiveFilterPills";
import { FilterRangeInput } from "./FilterRangeInput";
import { ListingAdvancedFilters } from "./ListingAdvancedFilters";
import {
  parseListingSearchParams,
  serializeListingSearchParams,
  toggleTagInFilters,
  getSortOptions,
  type ListingFilters,
} from "@/lib/listing-filters-shared";

interface ListingFiltersProps {
  districtOptions: string[];
}

export function ListingFilters({ districtOptions }: ListingFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const filters = useMemo(
    () => parseListingSearchParams(searchParams),
    [searchParams]
  );

  function applyFilters(next: ListingFilters) {
    const params = serializeListingSearchParams({ ...next, page: 1 });
    router.push(`/listings?${params.toString()}`, { scroll: false });
  }

  function update(patch: Partial<ListingFilters>) {
    applyFilters({ ...filters, ...patch });
  }

  function resetAll() {
    router.push("/listings", { scroll: false });
  }

  const activeItems = useMemo(
    () => buildActiveFilterItems(filters, applyFilters),
    // applyFilters closes over filters; rebuild when URL-derived filters change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters]
  );

  const sortOptions = getSortOptions();

  return (
    <div className="space-y-4">
      <ActiveFilterPills items={activeItems} onClearAll={resetAll} />

      <form
        className="rounded-xl border border-slate-200 bg-white p-4"
        onSubmit={(e) => e.preventDefault()}
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">類型</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.type ?? ""}
              onChange={(e) => update({ type: e.target.value || undefined })}
            >
              <option value="">全部</option>
              <option value="sale">售盤</option>
              <option value="rent">租盤</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">資料來源</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.source ?? ""}
              onChange={(e) => update({ source: e.target.value || undefined })}
            >
              <option value="">全部</option>
              <option value="28hse">28Hse</option>
              <option value="squarefoot">Squarefoot</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">搜尋關鍵字</span>
            <input
              key={filters.q ?? ""}
              type="text"
              className="rounded-lg border border-slate-300 px-3 py-2"
              placeholder="屋苑、地區、標題"
              defaultValue={filters.q ?? ""}
              onBlur={(e) => update({ q: e.target.value.trim() || undefined })}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">排序</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.sort ?? "latest"}
              onChange={(e) =>
                update({ sort: e.target.value as ListingFilters["sort"] })
              }
            >
              {sortOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end gap-2 md:col-span-2">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {advancedOpen ? "收起篩選" : "進階篩選"}
            </button>
            <button
              type="button"
              onClick={resetAll}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50"
              title="重設"
            >
              ↺
            </button>
          </div>
        </div>

        <div className="mt-3 border-t border-slate-100 pt-3">
          <FilterRangeInput
            label="售價（萬元）"
            minLabel="最低價"
            maxLabel="最高價"
            minPlaceholder="例如 200"
            maxPlaceholder="例如 800"
            unit="wan"
            minValue={filters.minPrice}
            maxValue={filters.maxPrice}
            onMinChange={(minPrice) => update({ minPrice })}
            onMaxChange={(maxPrice) => update({ maxPrice })}
          />
        </div>

        {advancedOpen && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <ListingAdvancedFilters
              filters={filters}
              districtOptions={districtOptions}
              onToggleTag={(tag) => applyFilters(toggleTagInFilters(filters, tag))}
              onUpdate={update}
            />
          </div>
        )}
      </form>
    </div>
  );
}
