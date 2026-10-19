"use client";

import { cn } from "@/lib/utils";

/**
 * Status filter chips (iteration #13): the count badges that used to live in
 * per-tab stat cards — now they ARE the filter ("закрыть фильтрами"). One row
 * of pills: «Все N · Просрочено 2 · Сегодня 1 …»; the active pill is filled.
 */

export interface FilterChip {
  value: string;
  label: string;
  count?: number;
}

export function StatusChips({
  label,
  value,
  onChange,
  chips,
}: {
  /** Group aria-label. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  chips: FilterChip[];
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      {chips.map((chip) => {
        const active = chip.value === value;
        return (
          <button
            key={chip.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(chip.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              active
                ? "border-transparent bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:border-ring/40 hover:text-foreground",
            )}
          >
            {chip.label}
            {chip.count !== undefined && (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] leading-4 tabular-nums",
                  active ? "bg-primary-foreground/20" : "bg-muted text-foreground",
                )}
              >
                {chip.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
