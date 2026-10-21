"use client";

import type { Key, ReactNode } from "react";
import { FileSpreadsheet, FileText, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/**
 * Bulk selection (iteration #12): checkboxes in every list layout plus a
 * bulk-action bar. The selection holds row KEYS, survives mode switches and
 * page turns, and is reset when the driving filter (resetKey) changes —
 * via the adjust-state-during-render pattern, no effects.
 */

export interface ListSelection<T> {
  /** Is this row selected? */
  isSelected: (item: T) => boolean;
  /** Toggle one row. */
  toggle: (item: T) => void;
  /** Keys of the currently selected rows. */
  keys: ReadonlySet<Key>;
  /** How many rows are selected. */
  count: number;
  /** Drop the whole selection. */
  clear: () => void;
}

export function useListSelection<T>(keyOf: (item: T) => Key, resetKey: string): ListSelection<T> {
  const [keys, setKeys] = useState<Set<Key>>(new Set());
  const [lastKey, setLastKey] = useState(resetKey);
  if (lastKey !== resetKey) {
    setLastKey(resetKey);
    setKeys(new Set());
  }

  return {
    isSelected: (item) => keys.has(keyOf(item)),
    toggle: (item) => {
      const key = keyOf(item);
      setKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    },
    keys,
    count: keys.size,
    clear: () => setKeys(new Set()),
  };
}

/** Header checkbox state for the current page: off / some / all. */
export function pageSelectState<T>(
  pageItems: readonly T[],
  selection: ListSelection<T>,
): { checked: boolean; indeterminate: boolean } {
  const selectedOnPage = pageItems.filter((item) => selection.isSelected(item)).length;
  if (selectedOnPage === 0) return { checked: false, indeterminate: false };
  if (selectedOnPage === pageItems.length) return { checked: true, indeterminate: false };
  return { checked: false, indeterminate: true };
}

/** Toggle every row of the current page at once. */
export function togglePage<T>(pageItems: readonly T[], selection: ListSelection<T>): void {
  const state = pageSelectState(pageItems, selection);
  if (state.checked || state.indeterminate) {
    selection.clear();
    return;
  }
  for (const item of pageItems) selection.toggle(item);
}

/** Row checkbox: stops propagation so the row's own click handler (open
 *  detail, quick actions) does not fire when ticking. Carries the .tap-zone
 *  finger plate (44px hit area, globals.css) — the bare box is ~16px. */
export function RowCheckbox({
  checked,
  onToggle,
  label,
  className,
}: {
  checked: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
}) {
  return (
    <Checkbox
      checked={checked}
      onCheckedChange={onToggle}
      aria-label={label}
      className={cn("tap-zone pointer-events-auto", className)}
      onClick={(event) => event.stopPropagation()}
    />
  );
}

/** The bulk-action bar shown while rows are selected: «Выбрано: N» + actions.
 *  onExport (iteration #23) adds the «XLSX» button — the caller receives the
 *  selected rows and builds the sheet with downloadXlsx. onExportCsv
 *  (iteration #25) adds a plain-text «CSV» button (lib/csv.ts). */
export function BulkActionBar({
  count,
  onClear,
  onExport,
  onExportCsv,
  children,
}: {
  count: number;
  onClear: () => void;
  onExport?: () => void;
  onExportCsv?: () => void;
  children?: ReactNode;
}) {
  const t = useTranslations("list");
  if (count === 0) return null;
  return (
    <div
      role="toolbar"
      aria-label={t("selectedCount", { count })}
      className="flex flex-wrap items-center gap-2 rounded-xl border bg-primary/5 px-3 py-2"
    >
      <p className="mr-auto text-sm font-medium tabular-nums" aria-live="polite">
        {t("selectedCount", { count })}
      </p>
      {onExport !== undefined && (
        <Button type="button" variant="outline" size="sm" onClick={onExport}>
          <FileSpreadsheet className="size-4" aria-hidden />
          {t("bulkExportXlsx")}
        </Button>
      )}
      {onExportCsv !== undefined && (
        <Button type="button" variant="outline" size="sm" onClick={onExportCsv}>
          <FileText className="size-4" aria-hidden />
          {t("bulkExportCsv")}
        </Button>
      )}
      {children}
      <Button type="button" variant="ghost" size="sm" onClick={onClear} aria-label={t("clearSelection")}>
        <X className="size-4" aria-hidden />
        {t("clearSelection")}
      </Button>
    </div>
  );
}
