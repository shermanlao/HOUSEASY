"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ActiveFilterPills,
  buildActiveFilterItems,
} from "./ActiveFilterPills";
import { ListingFilterFields } from "./ListingFilterFields";
import { ListingSortSelect } from "./ListingSortSelect";
import { filterDistrictOptionsByRegion } from "@/lib/hk-regions";
import {
  areListingFiltersEqual,
  emptyListingFilters,
  filterDistrictOptionsForUi,
  parseListingSearchParams,
  serializeListingSearchParams,
  toggleTagInFilters,
  type ListingFilters,
} from "@/lib/listing-filters-shared";

interface ListingFiltersProps {
  districtOptions: string[];
}

function countActiveFilters(filters: ListingFilters): number {
  return buildActiveFilterItems(filters, () => {}).length;
}

export function ListingFilters({ districtOptions }: ListingFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const uiDistrictOptions = useMemo(
    () => filterDistrictOptionsForUi(districtOptions),
    [districtOptions]
  );

  const appliedFilters = useMemo(
    () => parseListingSearchParams(searchParams),
    [searchParams]
  );

  const [draft, setDraft] = useState<ListingFilters>(appliedFilters);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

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

  function resetAll() {
    setDraft(emptyListingFilters());
    setMobileSheetOpen(false);
    router.push("/listings", { scroll: false });
  }

  function resetDraft() {
    setDraft(emptyListingFilters());
  }

  const isDirty = !areListingFiltersEqual(draft, appliedFilters);

  const activeItems = useMemo(
    () => buildActiveFilterItems(appliedFilters, commitFilters),
    [appliedFilters, commitFilters]
  );

  const activeFilterCount = useMemo(
    () => countActiveFilters(appliedFilters),
    [appliedFilters]
  );

  const draftDistrictOptions = useMemo(
    () => filterDistrictOptionsByRegion(uiDistrictOptions, draft.region),
    [uiDistrictOptions, draft.region]
  );

  const toggleTag = useCallback((tag: string) => {
    setDraft((prev) => toggleTagInFilters(prev, tag));
  }, []);

  useEffect(() => {
    if (!mobileSheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileSheetOpen]);

  const submitForm = (e?: React.FormEvent) => {
    e?.preventDefault();
    commitFilters(draft);
    setMobileSheetOpen(false);
  };

  const filterFieldsProps = {
    draft,
    districtOptions: draftDistrictOptions,
    onPatch: patchDraft,
    onToggleTag: toggleTag,
  };

  return (
    <>
      {/* Mobile layout */}
      <div className="space-y-3 lg:hidden">
        <form
          onSubmit={submitForm}
          className="flex gap-2"
          aria-label="關鍵字搜尋"
        >
          <input
            type="search"
            className="min-w-0 flex-1 rounded-lg border-2 border-slate-400 px-3 py-2.5 text-sm"
            placeholder="屋苑、地區、標題"
            value={draft.q ?? ""}
            onChange={(e) => {
              const v = e.target.value;
              patchDraft({ q: v ? v : undefined });
            }}
          />
          <button
            type="submit"
            className="shrink-0 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            搜尋
          </button>
        </form>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setDraft(appliedFilters);
              setMobileSheetOpen(true);
            }}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm"
          >
            <span aria-hidden>☰</span>
            篩選
            {activeFilterCount > 0 ? (
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                {activeFilterCount}
              </span>
            ) : null}
          </button>
          <ListingSortSelect className="flex-shrink-0" />
        </div>

        <ActiveFilterPills
          items={activeItems}
          onClearAll={resetAll}
          variant="compact"
        />
      </div>

      {/* Mobile filter sheet */}
      {mobileSheetOpen ? (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal
          aria-label="篩選"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/40"
            aria-label="關閉篩選"
            onClick={() => {
              setDraft(appliedFilters);
              setMobileSheetOpen(false);
            }}
          />
          <div className="absolute inset-x-0 bottom-0 flex max-h-[min(92dvh,100%)] flex-col rounded-t-2xl bg-white shadow-xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3">
              <span className="text-base font-semibold text-slate-900">
                篩選
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={resetAll}
                  className="text-sm text-slate-500 hover:text-slate-800"
                >
                  ↺ 重設全部
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDraft(appliedFilters);
                    setMobileSheetOpen(false);
                  }}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  aria-label="關閉"
                >
                  ✕
                </button>
              </div>
            </div>

            <form
              onSubmit={submitForm}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
                <ListingFilterFields {...filterFieldsProps} />
              </div>

              <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                <button
                  type="button"
                  onClick={resetDraft}
                  className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  重設
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] flex-[2] rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
                >
                  套用
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Desktop left panel — sticky so actions stay in view while results scroll */}
      <aside className="hidden lg:sticky lg:top-4 lg:z-10 lg:flex lg:w-[300px] lg:shrink-0 lg:self-start lg:flex-col">
        <form
          onSubmit={submitForm}
          className="flex max-h-[calc(100dvh-19.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
        >
          <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <span className="text-slate-500" aria-hidden>
                ☰
              </span>
              篩選
            </span>
            <button
              type="button"
              onClick={resetAll}
              className="text-xs text-slate-500 hover:text-slate-800"
            >
              ↺ 重設全部
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4">
            <ListingFilterFields {...filterFieldsProps} />
          </div>

          <div className="flex shrink-0 gap-3 border-t border-slate-200 bg-white px-4 py-3">
            <button
              type="button"
              onClick={resetDraft}
              className="min-h-[44px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              重設
            </button>
            <button
              type="submit"
              disabled={!isDirty}
              className="min-h-[44px] flex-[2] rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
            >
              套用
            </button>
          </div>
          {isDirty ? (
            <p className="sr-only">有未套用的變更</p>
          ) : null}
        </form>
      </aside>
    </>
  );
}