"use client";

import { TriStateFilterChip } from "./TriStateFilterChip";
import type { FilterMode } from "@/lib/listing-filters-shared";

interface FilterChipGroupProps {
  label: string;
  options: string[];
  getMode: (tag: string) => FilterMode;
  onToggle: (tag: string) => void;
}

export function FilterChipGroup({
  label,
  options,
  getMode,
  onToggle,
}: FilterChipGroupProps) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <TriStateFilterChip
            key={option}
            label={option}
            mode={getMode(option)}
            onClick={() => onToggle(option)}
          />
        ))}
      </div>
    </div>
  );
}
