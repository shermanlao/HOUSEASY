"use client";

import type { FilterMode } from "@/lib/listing-filters-shared";

interface TriStateFilterChipProps {
  label: string;
  mode: FilterMode;
  onClick: () => void;
}

export function TriStateFilterChip({ label, mode, onClick }: TriStateFilterChipProps) {
  const base =
    "rounded-full border px-3 py-1 text-xs font-medium transition-colors";

  const styles: Record<FilterMode, string> = {
    neutral: `${base} border-slate-200 bg-white text-slate-600 hover:border-slate-300`,
    include: `${base} border-emerald-500 bg-emerald-50 text-emerald-800`,
    exclude: `${base} border-red-400 bg-red-50 text-red-700 line-through`,
  };

  const prefix: Record<FilterMode, string> = {
    neutral: "",
    include: "+ ",
    exclude: "− ",
  };

  return (
    <button type="button" onClick={onClick} className={styles[mode]}>
      {prefix[mode]}
      {label}
    </button>
  );
}
