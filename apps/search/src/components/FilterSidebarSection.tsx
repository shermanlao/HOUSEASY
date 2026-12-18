"use client";

import { useState } from "react";

interface FilterSidebarSectionProps {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

export function FilterSidebarSection({
  title,
  children,
  defaultOpen = false,
}: FilterSidebarSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="border-t border-slate-200">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800"
        aria-expanded={open}
      >
        {title}
        <span className="text-slate-400" aria-hidden>
          {open ? "▾" : "›"}
        </span>
      </button>
      {open ? <div className="space-y-3 pb-3">{children}</div> : null}
    </div>
  );
}