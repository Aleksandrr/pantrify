"use client";

import { cn } from "@/lib/utils";

/**
 * Dashboard charts (iteration #13): lightweight CSS bars — no chart library,
 * no bundle cost, keyboard-accessible titles on every bar. All charts live in
 * wide (2×1) widget cards and share the same ink: primary bars, muted axes.
 */

export interface BarDatum {
  key: string;
  label: string;
  value: number;
  /** Textual value for the title/tooltip (formatted price or count). */
  displayValue: string;
  emphasize?: boolean;
}

/** Vertical bar chart: one column per datum, value shown on hover.
 *  The column under a bar is bar + 4px gap + 10px axis label, so the bars
 *  scale against `height - 14` — the tallest column fills the box exactly
 *  instead of poking above it into the explanation row (iteration #19,
 *  confirmed by live box measurement: 69px columns in a 56px box). */
export function BarChart({ data, ariaLabel, height = 56 }: { data: BarDatum[]; ariaLabel: string; height?: number }) {
  const plotHeight = Math.max(24, height - 14);
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className="flex h-full min-w-0 flex-1 items-end gap-1"
      style={{ maxHeight: height }}
    >
      {data.map((datum) => (
        <div key={datum.key} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1" title={`${datum.label}: ${datum.displayValue}`}>
          <div
            className={cn(
              "w-full min-w-1 rounded-t-sm transition-colors",
              datum.value === 0 ? "bg-muted" : datum.emphasize ? "bg-warning" : "bg-primary/75 hover:bg-primary",
            )}
            style={{ height: `${Math.max(datum.value === 0 ? 2 : 6, Math.round((datum.value / max) * plotHeight))}px` }}
          />
          <span className="w-full truncate text-center text-[10px] leading-none text-muted-foreground">{datum.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Horizontal bars with labels — for ranked lists (value by group). */
export function HBarChart({
  data,
  ariaLabel,
  formatValue,
}: {
  data: { name: string; value: number; displayValue: string }[];
  ariaLabel: string;
  formatValue?: (value: number) => string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  void formatValue;
  return (
    <div role="img" aria-label={ariaLabel} className="flex min-w-0 flex-1 flex-col justify-center gap-1">
      {data.map((datum) => (
        <div key={datum.name} className="flex min-w-0 items-center gap-2" title={`${datum.name}: ${datum.displayValue}`}>
          <span className="w-20 shrink-0 truncate text-[11px] text-muted-foreground">{datum.name}</span>
          <span className="h-2 min-w-1 flex-1 overflow-hidden rounded-full bg-muted">
            <span
              className="block h-full rounded-full bg-primary/75 transition-colors hover:bg-primary"
              style={{ width: `${Math.max(4, Math.round((datum.value / max) * 100))}%` }}
            />
          </span>
          <span className="w-16 shrink-0 text-right text-[11px] font-medium tabular-nums">{datum.displayValue}</span>
        </div>
      ))}
    </div>
  );
}
