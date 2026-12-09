"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ActiveFilterPills,
  buildActiveFilterItems,
} from "./ActiveFilterPills";
import { FilterRangeInput } from "./FilterRangeInput";
import { ListingAdvancedFilters } from "./ListingAdvancedFilters";
import { filterDistrictOptionsByRegion } from "@/lib/hk-regions";
import {
  areListingFiltersEqual,
  emptyListingFilters,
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

  const appliedFilters = useMemo(
    () => parseListingSearchParams(searchParams),
    [searchParams]
  );

  const [draft, setDraft] = useState<ListingFilters>(appliedFilters);

  useEffect(() => {
    setDraft(appliedFilters);
  }, [appliedFilters]);

  const commitFilters = useCallback(
    (next: ListingFilters) => {
      const params = serializeListingSearchParams({
        ...next,
        q: next.q?.trim() || undefined,
        page: 1,
      });
      const query = params.toString();
      router.push(query ? `/listings?${query}` : "/listings", { scroll: false });
    },
    [router]
  );

  function patchDraft(patch: Partial<ListingFilters>) {
    setDraft((prev) => ({ ...prev, ...patch }));
  }

  function resetDraft() {
    setDraft(emptyListingFilters());
  }

  function resetAllApplied() {
    router.push("/listings", { scroll: false });
  }

  const isDirty = !areListingFiltersEqual(draft, appliedFilters);

  const activeItems = useMemo(
    () => buildActiveFilterItems(appliedFilters, commitFilters),
    [appliedFilters, commitFilters]
  );

  const sortOptions = getSortOptions();

  const draftDistrictOptions = useMemo(
    () => filterDistrictOptionsByRegion(districtOptions, draft.region),
    [districtOptions, draft.region]
  );

  return (
    <div className="space-y-4">
      <ActiveFilterPills items={activeItems} onClearAll={resetAllApplied} />

      <form
        className="relative rounded-xl border border-slate-200 bg-white p-4 pb-20 sm:pb-4"
        onSubmit={(e) => {
          e.preventDefault();
          commitFilters(draft);
        }}
      >
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">類型</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={draft.type ?? ""}
              onChange={(e) => patchDraft({ type: e.target.value || undefined })}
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
              value={draft.source ?? ""}
              onChange={(e) =>
                patchDraft({ source: e.target.value || undefined })
              }
            >
              <option value="">全部</option>
              <option value="28hse">28Hse</option>
              <option value="squarefoot">Squarefoot</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">搜尋關鍵字</span>
            <input
              type="text"
              className="rounded-lg border border-slate-300 px-3 py-2"
              placeholder="屋苑、地區、標題"
              value={draft.q ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                patchDraft({ q: v ? v : undefined });
              }}
            />
          </label>

          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">排序</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={draft.sort ?? "latest"}
              onChange={(e) =>
                patchDraft({ sort: e.target.value as ListingFilters["sort"] })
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
              onClick={resetDraft}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-500 hover:bg-slate-50"
              title="重設草稿"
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
            minValue={draft.minPrice}
            maxValue={draft.maxPrice}
            onMinChange={(minPrice) => patchDraft({ minPrice })}
            onMaxChange={(maxPrice) => patchDraft({ maxPrice })}
          />
        </div>

        {advancedOpen && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <ListingAdvancedFilters
              filters={draft}
              districtOptions={draftDistrictOptions}
              onToggleTag={(tag) =>
                setDraft((prev) => toggleTagInFilters(prev, tag))
              }
              onUpdate={patchDraft}
            />
          </div>
        )}

        <div
          className={`${
            advancedOpen
              ? "fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] backdrop-blur sm:static sm:mt-4 sm:border-t sm:border-slate-100 sm:bg-transparent sm:p-0 sm:pt-4 sm:shadow-none"
              : "mt-4 border-t border-slate-100 pt-4"
          }`}
        >
          <div className="mx-auto flex max-w-7xl items-center gap-3 sm:max-w-none">
            {isDirty && (
              <span className="hidden text-xs text-amber-700 sm:inline">
                有未套用的變更
              </span>
            )}
            <button
              type="submit"
              disabled={!isDirty}
              className="min-h-[44px] flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 sm:flex-none sm:min-w-[8rem]"
            >
              套用
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}