"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/**
 * Labeled filter select (iteration #12): a small caption above the select
 * tells a non-technical user WHAT the control filters («Место», «Статус»…)
 * — the plain value ("Все") no longer has to guess its own meaning.
 * Works in every list layout, including the table mode.
 *
 * Iteration #35 removed LabeledSearch (the plain per-column search string):
 * the table columns now use the Excel AutoFilter (column-filter-menu.tsx).
 */

export interface FilterOption {
  value: string;
  label: string;
}

export function LabeledSelect({
  label,
  value,
  onChange,
  options,
  allLabel,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterOption[];
  /** Prepends an "all" option with this text when provided. */
  allLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <span className="text-xs font-medium text-muted-foreground" aria-hidden>
        {label}
      </span>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-72">
          {allLabel !== undefined && <SelectItem value="all">{allLabel}</SelectItem>}
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
