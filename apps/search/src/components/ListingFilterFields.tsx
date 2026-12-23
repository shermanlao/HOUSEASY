"use client";

import { FilterChipGroup } from "./FilterChipGroup";
import { FilterRangeInput } from "./FilterRangeInput";
import { FilterSidebarSection } from "./FilterSidebarSection";
import {
  H28_AREA_PRESETS,
  H28_PRICE_PRESETS,
  H28_REGIONS,
  H28_ROOM_OPTIONS,
  type H28Region,
} from "@/lib/h28-filter-vocabulary";
import { isDistrictInRegion } from "@/lib/hk-regions";
import type { FilterMode, ListingFilters } from "@/lib/listing-filters-shared";
import { getFilterGroups, getTagMode } from "@/lib/listing-filters-shared";

const H28_AGE_PRESETS = [
  { label: "不限", min: undefined, max: undefined },
  { label: "1年內", min: undefined, max: 1 },
  { label: "5年內", min: undefined, max: 5 },
  { label: "10年內", min: undefined, max: 10 },
  { label: "15年內", min: undefined, max: 15 },
  { label: "20年內", min: undefined, max: 20 },
  { label: "30年內", min: undefined, max: 30 },
] as const;

interface ListingFilterFieldsProps {
  draft: ListingFilters;
  districtOptions: string[];
  hideKeyword?: boolean;
  onPatch: (patch: Partial<ListingFilters>) => void;
  onToggleTag: (tag: string) => void;
}

function PresetChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
        active
          ? "border-slate-800 bg-slate-800 text-white"
          : "border-slate-200 text-slate-600 hover:border-slate-300"
      }`}
    >
      {label}
    </button>
  );
}

function pricePresetActive(
  filters: ListingFilters,
  preset: { min?: number; max?: number }
): boolean {
  return filters.minPrice === preset.min && filters.maxPrice === preset.max;
}

function areaPresetActive(
  filters: ListingFilters,
  preset: { min?: number; max?: number }
): boolean {
  return filters.minArea === preset.min && filters.maxArea === preset.max;
}

function agePresetActive(
  filters: ListingFilters,
  preset: { min?: number; max?: number }
): boolean {
  return filters.minAge === preset.min && filters.maxAge === preset.max;
}

export function ListingFilterFields({
  draft,
  districtOptions,
  hideKeyword = false,
  onPatch,
  onToggleTag,
}: ListingFilterFieldsProps) {
  const include = draft.includeTags ?? [];
  const exclude = draft.excludeTags ?? [];
  const getMode = (tag: string): FilterMode => getTagMode(tag, include, exclude);
  const isRent = draft.type === "rent";
  const areaType = draft.areaType ?? "saleable";

  return (
    <div className="space-y-5">
      {!hideKeyword && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-slate-800">
            <span className="sr-only">搜尋</span>
            搜尋關鍵字
          </p>
          <div className="flex gap-2">
            <input
              type="search"
              className="min-w-0 flex-1 rounded-lg border-2 border-slate-400 px-3 py-2.5 text-sm placeholder:text-slate-400"
              placeholder="屋苑、地區、標題"
              value={draft.q ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                onPatch({ q: v ? v : undefined });
              }}
            />
            <button
              type="submit"
              className="shrink-0 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              搜尋
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-800">類型</p>
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          {(
            [
              { value: undefined, label: "全部" },
              { value: "sale" as const, label: "售盤" },
              { value: "rent" as const, label: "租盤" },
            ] as const
          ).map((opt) => {
            const selected =
              opt.value === undefined ? !draft.type : draft.type === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => onPatch({ type: opt.value })}
                className={`rounded-md px-2 py-2 text-sm font-medium transition-colors ${
                  selected
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium text-slate-800">位置</p>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            大區
            <select
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm text-slate-800"
              value={draft.region ?? ""}
              onChange={(e) => {
                const region = (e.target.value || undefined) as
                  | H28Region
                  | undefined;
                const patch: Partial<ListingFilters> = { region };
                if (
                  region &&
                  draft.district &&
                  !isDistrictInRegion(draft.district, region)
                ) {
                  patch.district = undefined;
                }
                onPatch(patch);
              }}
            >
              <option value="">不限</option>
              {H28_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-slate-600">
            地區
            <select
              className="rounded-lg border border-slate-300 px-2 py-2 text-sm text-slate-800"
              value={draft.district ?? ""}
              onChange={(e) =>
                onPatch({ district: e.target.value || undefined })
              }
            >
              <option value="">不限</option>
              {districtOptions.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="space-y-3">
        {isRent ? (
          <FilterRangeInput
            label="租金（元）"
            minLabel="最低租金"
            maxLabel="最高租金"
            minPlaceholder="例如 12000"
            maxPlaceholder="例如 35000"
            unit="raw"
            minValue={draft.minPrice}
            maxValue={draft.maxPrice}
            onMinChange={(minPrice) => onPatch({ minPrice })}
            onMaxChange={(maxPrice) => onPatch({ maxPrice })}
          />
        ) : (
          <>
            <FilterRangeInput
              label="售價（萬元）"
              minLabel="最低價"
              maxLabel="最高價"
              minPlaceholder="例如 200"
              maxPlaceholder="例如 800"
              unit="wan"
              minValue={draft.minPrice}
              maxValue={draft.maxPrice}
              onMinChange={(minPrice) => onPatch({ minPrice })}
              onMaxChange={(maxPrice) => onPatch({ maxPrice })}
            />
            <div className="flex flex-wrap gap-2">
              {H28_PRICE_PRESETS.map((preset) => (
                <PresetChip
                  key={preset.label}
                  label={preset.label}
                  active={pricePresetActive(draft, preset)}
                  onClick={() =>
                    onPatch({ minPrice: preset.min, maxPrice: preset.max })
                  }
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-800">呎價</p>
        <div className="flex flex-wrap gap-2">
          {(["saleable", "gross"] as const).map((type) => (
            <button
              key={`psf-${type}`}
              type="button"
              onClick={() => onPatch({ psfAreaType: type })}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                (draft.psfAreaType ?? "saleable") === type
                  ? "border-slate-800 bg-slate-800 text-white"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              {type === "saleable" ? "實用呎價" : "建築呎價"}
            </button>
          ))}
        </div>
        <FilterRangeInput
          label="呎價範圍（港元／平方呎）"
          minLabel="最低呎價"
          maxLabel="最高呎價"
          minPlaceholder="例如 8000"
          maxPlaceholder="例如 12000"
          unit="raw"
          minValue={draft.minPsf}
          maxValue={draft.maxPsf}
          onMinChange={(minPsf) => onPatch({ minPsf })}
          onMaxChange={(maxPsf) => onPatch({ maxPsf })}
        />
        <p className="text-xs text-slate-500">
          以售價除以可信面積計算；面積資料矛盾時唔會用錯呎價。
        </p>
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-800">面積</p>
        <div className="flex flex-wrap gap-2">
          {(["saleable", "gross"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onPatch({ areaType: type })}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${
                areaType === type
                  ? "border-slate-800 bg-slate-800 text-white"
                  : "border-slate-200 text-slate-600"
              }`}
            >
              {type === "saleable" ? "實用面積" : "建築面積"}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {H28_AREA_PRESETS.map((preset) => (
            <PresetChip
              key={preset.label}
              label={preset.label}
              active={areaPresetActive(draft, preset)}
              onClick={() =>
                onPatch({ minArea: preset.min, maxArea: preset.max })
              }
            />
          ))}
        </div>
        <FilterRangeInput
          label="自訂面積（平方呎）"
          minLabel="最小面積"
          maxLabel="最大面積"
          minPlaceholder="例如 300"
          maxPlaceholder="例如 1000"
          minValue={draft.minArea}
          maxValue={draft.maxArea}
          onMinChange={(minArea) => onPatch({ minArea })}
          onMaxChange={(maxArea) => onPatch({ maxArea })}
        />
      </div>

      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-800">房間數量</p>
        <div className="flex flex-wrap gap-2">
          {H28_ROOM_OPTIONS.map((opt) => {
            const selected = draft.rooms?.includes(opt.value);
            return (
              <PresetChip
                key={opt.value}
                label={opt.label}
                active={selected}
                onClick={() => {
                  const current = draft.rooms ?? [];
                  const next = selected
                    ? current.filter((r) => r !== opt.value)
                    : [...current, opt.value];
                  onPatch({
                    rooms: next.length ? next : undefined,
                    minRooms: undefined,
                    maxRooms: undefined,
                  });
                }}
              />
            );
          })}
        </div>
        <FilterRangeInput
          label="自訂房間數"
          minLabel="最少房間"
          maxLabel="最多房間"
          minPlaceholder="例如 1"
          maxPlaceholder="例如 3"
          minValue={draft.minRooms}
          maxValue={draft.maxRooms}
          onMinChange={(minRooms) =>
            onPatch({ minRooms, rooms: undefined })
          }
          onMaxChange={(maxRooms) =>
            onPatch({ maxRooms, rooms: undefined })
          }
        />
      </div>

      <label className="flex min-h-[44px] cursor-pointer items-start gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          className="mt-0.5 size-4 rounded border-slate-300"
          checked={Boolean(draft.hideViewed)}
          onChange={(e) =>
            onPatch({ hideViewed: e.target.checked ? true : undefined })
          }
          data-help-key="filter-hide-viewed"
        />
        <span>
          <span className="font-medium">隱藏已睇樓盤</span>
          <span className="text-xs text-slate-500"> （此裝置記錄）</span>
        </span>
      </label>

      <div className="space-y-0">
        <FilterSidebarSection title="港鐵步行">
          <p className="text-xs text-slate-500">
            依 28Hse 配套區塊「港鐵／地鐵站 X 分鐘步行」；無資料嘅盤唔會入篩選結果。
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[
              { label: "不限", value: undefined },
              { label: "5 分鐘內", value: 5 },
              { label: "10 分鐘內", value: 10 },
              { label: "15 分鐘內", value: 15 },
            ].map((preset) => (
              <PresetChip
                key={preset.label}
                label={preset.label}
                active={draft.maxMtrWalk === preset.value}
                onClick={() => onPatch({ maxMtrWalk: preset.value })}
              />
            ))}
          </div>
          <label className="mt-2 flex flex-col gap-1 text-xs text-slate-600">
            最長步行（分鐘）
            <input
              type="number"
              min={1}
              max={60}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="例如 8"
              value={draft.maxMtrWalk ?? ""}
              onChange={(e) => {
                const v = e.target.value.trim();
                onPatch({
                  maxMtrWalk: v ? parseInt(v, 10) : undefined,
                });
              }}
            />
          </label>
        </FilterSidebarSection>

        <FilterSidebarSection title="樓齡">
          <div className="flex flex-wrap gap-2">
            {H28_AGE_PRESETS.map((preset) => (
              <PresetChip
                key={preset.label}
                label={preset.label}
                active={agePresetActive(draft, preset)}
                onClick={() =>
                  onPatch({ minAge: preset.min, maxAge: preset.max })
                }
              />
            ))}
          </div>
          <FilterRangeInput
            label="自訂樓齡（年）"
            minLabel="最少年份"
            maxLabel="最多年份"
            minPlaceholder="例如 5"
            maxPlaceholder="例如 20"
            minValue={draft.minAge}
            maxValue={draft.maxAge}
            onMinChange={(minAge) => onPatch({ minAge })}
            onMaxChange={(maxAge) => onPatch({ maxAge })}
          />
        </FilterSidebarSection>

        <FilterSidebarSection title="校網">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-slate-600">校網標籤</span>
            <input
              type="text"
              className="rounded-lg border border-slate-300 px-3 py-2"
              placeholder="例如 74校網(元朗區)"
              value={draft.schoolNet ?? ""}
              onChange={(e) =>
                onPatch({ schoolNet: e.target.value.trim() || undefined })
              }
            />
            <span className="text-xs text-slate-500">
              可輸入完整校網標籤或部分編號，例如「74校網」
            </span>
          </label>
        </FilterSidebarSection>

        <FilterSidebarSection title="座向、樓層">
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              座向
              <select
                className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
                value={draft.orientation ?? ""}
                onChange={(e) =>
                  onPatch({ orientation: e.target.value || undefined })
                }
              >
                <option value="">不限</option>
                {["東", "東南", "南", "西南", "西", "西北", "北", "東北"].map(
                  (o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  )
                )}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs text-slate-600">
              樓層
              <select
                className="rounded-lg border border-slate-300 px-2 py-2 text-sm"
                value={draft.floor ?? ""}
                onChange={(e) =>
                  onPatch({ floor: e.target.value || undefined })
                }
              >
                <option value="">不限</option>
                {["全幢", "高層", "中層", "低層", "地下", "地庫"].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </FilterSidebarSection>

        <FilterSidebarSection title="資料來源">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-slate-600">來源</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={draft.source ?? ""}
              onChange={(e) =>
                onPatch({ source: e.target.value || undefined })
              }
            >
              <option value="">全部</option>
              <option value="28hse">28Hse</option>
              <option value="squarefoot">Squarefoot</option>
              <option value="houseasy_user">Houseasy 用戶刊登</option>
            </select>
          </label>
        </FilterSidebarSection>

        <FilterSidebarSection title="類別及標籤">
          <p className="text-xs text-slate-500">
            點一下包含，再點排除，再點清除
          </p>
          <div className="space-y-4">
            {getFilterGroups().map((group) => (
              <FilterChipGroup
                key={group.id}
                label={group.label}
                options={group.options}
                getMode={getMode}
                onToggle={onToggleTag}
              />
            ))}
          </div>
        </FilterSidebarSection>
      </div>
    </div>
  );
}