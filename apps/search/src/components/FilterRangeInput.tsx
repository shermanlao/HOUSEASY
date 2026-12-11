"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

const WAN = 10_000;

export type FilterRangeUnit = "raw" | "wan";

interface FilterRangeInputProps {
  label: string;
  minLabel?: string;
  maxLabel?: string;
  /** Canonical values (HKD for price; same unit as callbacks). */
  minValue?: number;
  maxValue?: number;
  minPlaceholder?: string;
  maxPlaceholder?: string;
  /**
   * `wan` = UI shows 萬 (÷10000); callbacks still receive HKD.
   * `raw` = UI matches canonical values (area, age, etc.).
   */
  unit?: FilterRangeUnit;
  onMinChange: (value: number | undefined) => void;
  onMaxChange: (value: number | undefined) => void;
}

function toDisplayText(value: number | undefined, unit: FilterRangeUnit): string {
  if (value == null) return "";
  if (unit === "wan") {
    const wan = value / WAN;
    return Number.isInteger(wan) ? String(wan) : String(Number(wan.toFixed(2)));
  }
  return String(value);
}

function parseInputValue(
  raw: string,
  unit: FilterRangeUnit
): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (unit === "wan") {
    const n = parseFloat(trimmed);
    if (Number.isNaN(n) || n < 0) return undefined;
    return Math.round(n * WAN);
  }
  const n = parseInt(trimmed, 10);
  return Number.isNaN(n) ? undefined : n;
}

export function FilterRangeInput({
  label,
  minLabel = "最低",
  maxLabel = "最高",
  minValue,
  maxValue,
  minPlaceholder,
  maxPlaceholder,
  unit = "raw",
  onMinChange,
  onMaxChange,
}: FilterRangeInputProps) {
  const [minText, setMinText] = useState(toDisplayText(minValue, unit));
  const [maxText, setMaxText] = useState(toDisplayText(maxValue, unit));

  useEffect(() => {
    setMinText(toDisplayText(minValue, unit));
  }, [minValue, unit]);

  useEffect(() => {
    setMaxText(toDisplayText(maxValue, unit));
  }, [maxValue, unit]);

  const suffix = unit === "wan" ? "萬" : null;

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-slate-600">{minLabel}</span>
          <div className="relative">
            <input
              type="number"
              min={0}
              step={unit === "wan" ? "any" : "1"}
              className={`w-full rounded-lg border border-slate-300 px-3 py-2 ${
                suffix ? "pr-10" : ""
              }`}
              placeholder={minPlaceholder}
              value={minText}
              onChange={(e) => setMinText(e.target.value)}
              onBlur={() => onMinChange(parseInputValue(minText, unit))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  flushSync(() => {
                    onMinChange(parseInputValue(minText, unit));
                  });
                }
              }}
            />
            {suffix && (
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-500">
                {suffix}
              </span>
            )}
          </div>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-slate-600">{maxLabel}</span>
          <div className="relative">
            <input
              type="number"
              min={0}
              step={unit === "wan" ? "any" : "1"}
              className={`w-full rounded-lg border border-slate-300 px-3 py-2 ${
                suffix ? "pr-10" : ""
              }`}
              placeholder={maxPlaceholder}
              value={maxText}
              onChange={(e) => setMaxText(e.target.value)}
              onBlur={() => onMaxChange(parseInputValue(maxText, unit))}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  flushSync(() => {
                    onMaxChange(parseInputValue(maxText, unit));
                  });
                }
              }}
            />
            {suffix && (
              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-slate-500">
                {suffix}
              </span>
            )}
          </div>
        </label>
      </div>
    </div>
  );
}
