"use client";

import type { ListingFilters } from "@/lib/listing-filters-shared";

export interface ActiveFilterItem {
  key: string;
  label: string;
  variant?: "include" | "exclude" | "default";
  onRemove: () => void;
}

interface ActiveFilterPillsProps {
  items: ActiveFilterItem[];
  onClearAll: () => void;
  /** `compact` = mobile chips without outer card (mockup style) */
  variant?: "default" | "compact";
}

const VARIANT_CLASS: Record<NonNullable<ActiveFilterItem["variant"]>, string> = {
  include:
    "border-emerald-400 bg-emerald-50 text-emerald-800",
  exclude: "border-red-300 bg-red-50 text-red-700",
  default: "border-slate-300 bg-slate-50 text-slate-700",
};

export function ActiveFilterPills({
  items,
  onClearAll,
  variant = "default",
}: ActiveFilterPillsProps) {
  if (!items.length) return null;

  const wrapperClass =
    variant === "compact"
      ? "flex flex-wrap items-center gap-2"
      : "flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3";

  return (
    <div className={wrapperClass}>
      {variant === "default" ? (
        <span className="text-xs text-slate-500">已選條件：</span>
      ) : null}
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          onClick={item.onRemove}
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs ${
            VARIANT_CLASS[item.variant ?? "default"]
          }`}
        >
          {item.label} ×
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="text-xs text-blue-600 underline hover:text-blue-800"
      >
        清除全部
      </button>
    </div>
  );
}

function formatPriceLabel(n: number): string {
  if (n >= 10_000) return `${(n / 10_000).toLocaleString("zh-HK")} 萬`;
  return n.toLocaleString("zh-HK");
}

/** Build removable pills for every active listing filter. */
export function buildActiveFilterItems(
  filters: ListingFilters,
  apply: (next: ListingFilters) => void
): ActiveFilterItem[] {
  const items: ActiveFilterItem[] = [];

  const clear = (patch: Partial<ListingFilters>) => {
    apply({ ...filters, ...patch });
  };

  if (filters.hideViewed) {
    items.push({
      key: "hideViewed",
      label: "隱藏已睇樓盤",
      onRemove: () => clear({ hideViewed: undefined }),
    });
  }

  if (filters.type === "sale") {
    items.push({
      key: "type",
      label: "類型：售盤",
      onRemove: () => clear({ type: undefined }),
    });
  } else if (filters.type === "rent") {
    items.push({
      key: "type",
      label: "類型：租盤",
      onRemove: () => clear({ type: undefined }),
    });
  }

  if (filters.source === "28hse") {
    items.push({
      key: "source",
      label: "來源：28Hse",
      onRemove: () => clear({ source: undefined }),
    });
  } else if (filters.source === "squarefoot") {
    items.push({
      key: "source",
      label: "來源：Squarefoot",
      onRemove: () => clear({ source: undefined }),
    });
  } else if (filters.source === "houseasy_user") {
    items.push({
      key: "source",
      label: "來源：Houseasy 用戶刊登",
      onRemove: () => clear({ source: undefined }),
    });
  }

  if (filters.schoolNet) {
    items.push({
      key: "schoolNet",
      label: `校網：${filters.schoolNet}`,
      onRemove: () => clear({ schoolNet: undefined }),
    });
  }

  if (filters.region) {
    items.push({
      key: "region",
      label: `大區：${filters.region}`,
      onRemove: () => clear({ region: undefined }),
    });
  }

  if (filters.district) {
    items.push({
      key: "district",
      label: `地區：${filters.district}`,
      onRemove: () => clear({ district: undefined }),
    });
  }

  if (filters.estate) {
    items.push({
      key: "estate",
      label: `屋苑：${filters.estate}`,
      onRemove: () => clear({ estate: undefined }),
    });
  }

  if (filters.q) {
    items.push({
      key: "q",
      label: `關鍵字：${filters.q}`,
      onRemove: () => clear({ q: undefined }),
    });
  }

  if (filters.minPrice != null || filters.maxPrice != null) {
    const min =
      filters.minPrice != null ? formatPriceLabel(filters.minPrice) : "不限";
    const max =
      filters.maxPrice != null ? formatPriceLabel(filters.maxPrice) : "不限";
    items.push({
      key: "price",
      label: `售價：${min} – ${max}`,
      onRemove: () => clear({ minPrice: undefined, maxPrice: undefined }),
    });
  }

  if (filters.minArea != null || filters.maxArea != null) {
    const areaLabel = filters.areaType === "gross" ? "建築" : "實用";
    const min = filters.minArea != null ? `${filters.minArea}` : "不限";
    const max = filters.maxArea != null ? `${filters.maxArea}` : "不限";
    items.push({
      key: "area",
      label: `${areaLabel}面積：${min} – ${max} 呎`,
      onRemove: () =>
        clear({ minArea: undefined, maxArea: undefined, areaType: undefined }),
    });
  }

  if (filters.rooms?.length) {
    items.push({
      key: "rooms",
      label: `房間：${filters.rooms.join("、")}`,
      onRemove: () => clear({ rooms: undefined }),
    });
  }

  if (filters.minRooms != null || filters.maxRooms != null) {
    const min = filters.minRooms != null ? String(filters.minRooms) : "不限";
    const max = filters.maxRooms != null ? String(filters.maxRooms) : "不限";
    items.push({
      key: "roomRange",
      label: `房間數：${min} – ${max}`,
      onRemove: () => clear({ minRooms: undefined, maxRooms: undefined }),
    });
  }

  if (filters.orientation) {
    items.push({
      key: "orientation",
      label: `座向：${filters.orientation}`,
      onRemove: () => clear({ orientation: undefined }),
    });
  }

  if (filters.floor) {
    items.push({
      key: "floor",
      label: `樓層：${filters.floor}`,
      onRemove: () => clear({ floor: undefined }),
    });
  }

  if (filters.minPsf != null || filters.maxPsf != null) {
    const psfLabel = filters.psfAreaType === "gross" ? "建築呎價" : "實用呎價";
    const min = filters.minPsf != null ? `${filters.minPsf}` : "不限";
    const max = filters.maxPsf != null ? `${filters.maxPsf}` : "不限";
    items.push({
      key: "psf",
      label: `${psfLabel}：${min} – ${max}`,
      onRemove: () =>
        clear({
          minPsf: undefined,
          maxPsf: undefined,
          psfAreaType: undefined,
        }),
    });
  }

  if (filters.maxMtrWalk != null) {
    items.push({
      key: "mtr",
      label: `港鐵步行：≤ ${filters.maxMtrWalk} 分鐘`,
      onRemove: () => clear({ maxMtrWalk: undefined }),
    });
  }

  if (filters.minAge != null || filters.maxAge != null) {
    const min = filters.minAge != null ? `${filters.minAge}` : "不限";
    const max = filters.maxAge != null ? `${filters.maxAge}` : "不限";
    items.push({
      key: "age",
      label: `樓齡：${min} – ${max} 年`,
      onRemove: () => clear({ minAge: undefined, maxAge: undefined }),
    });
  }

  for (const tag of filters.includeTags ?? []) {
    items.push({
      key: `inc-${tag}`,
      label: `包含 ${tag}`,
      variant: "include",
      onRemove: () => {
        const next = filters.includeTags?.filter((t) => t !== tag);
        clear({ includeTags: next?.length ? next : undefined });
      },
    });
  }

  for (const tag of filters.excludeTags ?? []) {
    items.push({
      key: `exc-${tag}`,
      label: `排除 ${tag}`,
      variant: "exclude",
      onRemove: () => {
        const next = filters.excludeTags?.filter((t) => t !== tag);
        clear({ excludeTags: next?.length ? next : undefined });
      },
    });
  }

  return items;
}
