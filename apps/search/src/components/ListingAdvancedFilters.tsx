"use client";

import { CollapsibleSection } from "./CollapsibleSection";
import { FilterChipGroup } from "./FilterChipGroup";
import { FilterRangeInput } from "./FilterRangeInput";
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

interface ListingAdvancedFiltersProps {
  filters: ListingFilters;
  districtOptions: string[];
  hideRegionDistrict?: boolean;
  showSourceOnMobile?: boolean;
  onToggleTag: (tag: string) => void;
  onUpdate: (patch: Partial<ListingFilters>) => void;
}

export function ListingAdvancedFilters({
  filters,
  districtOptions,
  hideRegionDistrict = false,
  showSourceOnMobile = false,
  onToggleTag,
  onUpdate,
}: ListingAdvancedFiltersProps) {
  const include = filters.includeTags ?? [];
  const exclude = filters.excludeTags ?? [];
  const getMode = (tag: string): FilterMode => getTagMode(tag, include, exclude);

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        點一下包含 · 再點排除 · 再點清除
      </p>

      {showSourceOnMobile && (
        <CollapsibleSection title="資料來源" defaultOpen>
          <label className="flex flex-col gap-1 text-sm sm:hidden">
            <span className="font-medium text-slate-700">來源</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.source ?? ""}
              onChange={(e) =>
                onUpdate({ source: e.target.value || undefined })
              }
            >
              <option value="">全部</option>
              <option value="28hse">28Hse</option>
              <option value="squarefoot">Squarefoot</option>
              <option value="houseasy_user">Houseasy 用戶刊登</option>
            </select>
          </label>
        </CollapsibleSection>
      )}

      {!hideRegionDistrict && (
        <CollapsibleSection title="區域" defaultOpen>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">大區</span>
              <select
                className="rounded-lg border border-slate-300 px-3 py-2"
                value={filters.region ?? ""}
                onChange={(e) => {
                  const region = (e.target.value || undefined) as
                    | H28Region
                    | undefined;
                  const patch: Partial<ListingFilters> = { region };
                  if (
                    region &&
                    filters.district &&
                    !isDistrictInRegion(filters.district, region)
                  ) {
                    patch.district = undefined;
                  }
                  onUpdate(patch);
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
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-slate-700">地區</span>
              <select
                className="rounded-lg border border-slate-300 px-3 py-2"
                value={filters.district ?? ""}
                onChange={(e) => onUpdate({ district: e.target.value || undefined })}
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
        </CollapsibleSection>
      )}

      <CollapsibleSection title="校網">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-slate-700">校網標籤</span>
          <input
            type="text"
            className="rounded-lg border border-slate-300 px-3 py-2"
            placeholder="例如 74校網(元朗區)"
            value={filters.schoolNet ?? ""}
            onChange={(e) =>
              onUpdate({ schoolNet: e.target.value.trim() || undefined })
            }
          />
          <span className="text-xs text-slate-500">
            可輸入完整校網標籤或部分編號，例如「74校網」
          </span>
        </label>
      </CollapsibleSection>

      <CollapsibleSection title="類別及標籤">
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
      </CollapsibleSection>

      <CollapsibleSection title="售價">
        <div className="flex flex-wrap gap-2">
          {H28_PRICE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onUpdate({ minPrice: preset.min, maxPrice: preset.max })
              }
              className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-slate-300"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <FilterRangeInput
            label="自訂售價（萬元）"
            minLabel="最低價"
            maxLabel="最高價"
            minPlaceholder="例如 200"
            maxPlaceholder="例如 800"
            unit="wan"
            minValue={filters.minPrice}
            maxValue={filters.maxPrice}
            onMinChange={(minPrice) => onUpdate({ minPrice })}
            onMaxChange={(maxPrice) => onUpdate({ maxPrice })}
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="面積">
        <div className="mb-3 flex gap-2">
          {(["saleable", "gross"] as const).map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onUpdate({ areaType: type })}
              className={`rounded-full border px-3 py-1 text-xs ${
                (filters.areaType ?? "saleable") === type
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
            <button
              key={preset.label}
              type="button"
              onClick={() => onUpdate({ minArea: preset.min, maxArea: preset.max })}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-slate-300"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <FilterRangeInput
            label="自訂面積（平方呎）"
            minLabel="最小面積"
            maxLabel="最大面積"
            minPlaceholder="例如 300"
            maxPlaceholder="例如 1000"
            minValue={filters.minArea}
            maxValue={filters.maxArea}
            onMinChange={(minArea) => onUpdate({ minArea })}
            onMaxChange={(maxArea) => onUpdate({ maxArea })}
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="房間數量">
        <div className="flex flex-wrap gap-2">
          {H28_ROOM_OPTIONS.map((opt) => {
            const selected = filters.rooms?.includes(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  const current = filters.rooms ?? [];
                  const next = selected
                    ? current.filter((r) => r !== opt.value)
                    : [...current, opt.value];
                  onUpdate({
                    rooms: next.length ? next : undefined,
                    minRooms: undefined,
                    maxRooms: undefined,
                  });
                }}
                className={`rounded-full border px-3 py-1 text-xs ${
                  selected
                    ? "border-slate-800 bg-slate-800 text-white"
                    : "border-slate-200 text-slate-600"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="mt-3">
          <FilterRangeInput
            label="自訂房間數"
            minLabel="最少房間"
            maxLabel="最多房間"
            minPlaceholder="例如 1"
            maxPlaceholder="例如 3"
            minValue={filters.minRooms}
            maxValue={filters.maxRooms}
            onMinChange={(minRooms) =>
              onUpdate({ minRooms, rooms: undefined })
            }
            onMaxChange={(maxRooms) =>
              onUpdate({ maxRooms, rooms: undefined })
            }
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="樓齡">
        <div className="flex flex-wrap gap-2">
          {H28_AGE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onUpdate({ minAge: preset.min, maxAge: preset.max })
              }
              className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600 hover:border-slate-300"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <FilterRangeInput
            label="自訂樓齡（年）"
            minLabel="最少年份"
            maxLabel="最多年份"
            minPlaceholder="例如 5"
            maxPlaceholder="例如 20"
            minValue={filters.minAge}
            maxValue={filters.maxAge}
            onMinChange={(minAge) => onUpdate({ minAge })}
            onMaxChange={(maxAge) => onUpdate({ maxAge })}
          />
        </div>
      </CollapsibleSection>

      <CollapsibleSection title="更多">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">座向</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.orientation ?? ""}
              onChange={(e) =>
                onUpdate({ orientation: e.target.value || undefined })
              }
            >
              <option value="">不限</option>
              {["東", "東南", "南", "西南", "西", "西北", "北", "東北"].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-slate-700">樓層</span>
            <select
              className="rounded-lg border border-slate-300 px-3 py-2"
              value={filters.floor ?? ""}
              onChange={(e) => onUpdate({ floor: e.target.value || undefined })}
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
      </CollapsibleSection>
    </div>
  );
}
