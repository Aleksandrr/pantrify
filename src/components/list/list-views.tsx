"use client";

import type { Key, ReactNode } from "react";
import { useCallback, useMemo, useState } from "react";
import type { ListMode } from "./list-prefs";
import { ColumnFilterMenu } from "./column-filter-menu";
import { pageSelectState, RowCheckbox, togglePage, type ListSelection } from "./list-selection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/**
 * Shared three-layout renderer for entity lists (iteration #11): the card
 * rows are exactly the pre-existing look, the table mode mirrors Grocy's
 * own data tables and the compact mode packs rows tight. Pagination is
 * applied by the caller (usePagedItems) — the list renders what it gets.
 * Iteration #12: an optional bulk-selection controller adds a leading
 * checkbox column / checkbox in every layout.
 */

export interface ListColumn<T> {
  header: string;
  cell: (item: T) => ReactNode;
  className?: string;
  /** Hide on screens below md (keeps the table usable on phones). */
  hiddenOnMobile?: boolean;
  /** Text representation of the cell used as the column's filter VALUE
   *  (iteration #35, Excel AutoFilter): must be display-ready — the popup
   *  lists these exact strings as checkboxes. A column WITH filterText
   *  renders a funnel button in its header (table mode); card/compact modes
   *  keep their own search affordances. */
  filterText?: (item: T) => string;
}

/** Per-column filter state wired into ListView's table header. */
export interface ColumnFiltersState {
  /** Selected values per column header; a missing key = «все» (no filter). */
  values: Record<string, readonly string[]>;
  /** Unique sorted values per column header — the popup's checkbox list. */
  options: Record<string, readonly string[]>;
  /** Set the selection for a column; an empty array resets to «все». */
  onChange: (header: string, next: readonly string[]) => void;
}

/**
 * Column filtering hook (iteration #23, Excel AutoFilter since #35): the
 * caller describes each column's plain-text projection (filterText — the
 * display-ready cell value); the hook collects the unique values (options)
 * and keeps the per-column SELECTION. A row survives while EVERY active
 * column shows one of its selected values (AND, exact match). Keyed by
 * header — headers are unique per list.
 */
export function useColumnFilters<T>(
  items: readonly T[],
  columns: readonly { header: string; filterText?: (item: T) => string }[],
): { filtered: readonly T[]; filters: ColumnFiltersState; activeCount: number } {
  const [values, setValues] = useState<Record<string, readonly string[]>>({});

  const options = useMemo(() => {
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
    const map: Record<string, readonly string[]> = {};
    for (const column of columns) {
      if (column.filterText === undefined) continue;
      const unique = new Set<string>();
      for (const item of items) unique.add(column.filterText(item));
      map[column.header] = Array.from(unique).sort(collator.compare);
    }
    return map;
  }, [items, columns]);

  const filtered = useMemo(() => {
    const selectors: { allowed: ReadonlySet<string>; textOf: (item: T) => string }[] = [];
    for (const column of columns) {
      if (column.filterText === undefined) continue;
      const selected = values[column.header];
      if (selected === undefined || selected.length === 0) continue;
      selectors.push({ allowed: new Set(selected), textOf: column.filterText });
    }
    if (selectors.length === 0) return items;
    return items.filter((item) => selectors.every(({ allowed, textOf }) => allowed.has(textOf(item))));
  }, [items, columns, values]);

  const onChange = useCallback((header: string, next: readonly string[]) => {
    setValues((prev) => {
      if (next.length === 0) {
        const { [header]: _dropped, ...rest } = prev;
        return rest;
      }
      return { ...prev, [header]: next };
    });
  }, []);

  const activeCount = Object.entries(values).filter(([, selected]) => selected.length > 0).length;

  return { filtered, filters: { values, options, onChange }, activeCount };
}

/** Selection wiring rendered identically in every layout. */
export interface SelectionAdapter<T> {
  selection: ListSelection<T>;
  /** Checkbox state for the header / "select all" affordance. */
  pageItems: readonly T[];
  /** Accessible name of one row for its checkbox label. */
  rowLabel: (item: T) => string;
  /** Accessible name of the select-all checkbox. */
  selectAllLabel: string;
}

function SelectAllCheckbox<T>({ adapter }: { adapter: SelectionAdapter<T> }) {
  const state = pageSelectState(adapter.pageItems, adapter.selection);
  return (
    <Checkbox
      checked={state.indeterminate ? "indeterminate" : state.checked}
      onCheckedChange={() => togglePage(adapter.pageItems, adapter.selection)}
      aria-label={adapter.selectAllLabel}
      className="tap-zone"
      onClick={(event) => event.stopPropagation()}
    />
  );
}

export function ListView<T>({
  mode,
  items,
  columns,
  renderCard,
  renderCompact,
  keyOf,
  ariaLabel,
  selectionAdapter,
  columnFilters,
}: {
  mode: ListMode;
  items: readonly T[];
  columns: ListColumn<T>[];
  /** Full row content for the cards mode (without the <li>). */
  renderCard: (item: T) => ReactNode;
  /** Row content for the compact mode (without the <li>). */
  renderCompact: (item: T) => ReactNode;
  keyOf: (item: T) => Key;
  ariaLabel: string;
  selectionAdapter?: SelectionAdapter<T>;
  /** Per-column Excel AutoFilter state (table mode only). Build it with
   *  useColumnFilters on the caller side and pass it through. */
  columnFilters?: ColumnFiltersState;
}) {
  if (mode === "table") {
    const filterable = columnFilters !== undefined && columns.some((column) => column.filterText !== undefined);
    return (
      <div className="overflow-x-auto rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50 hover:bg-muted/50">
              {selectionAdapter !== undefined && (
                <TableHead className="w-10 pl-4">
                  <SelectAllCheckbox adapter={selectionAdapter} />
                </TableHead>
              )}
              {columns.map((column, index) => (
                <TableHead
                  key={column.header}
                  className={cn(
                    index === 0 && selectionAdapter === undefined && "pl-4",
                    column.hiddenOnMobile && "hidden md:table-cell",
                    column.className,
                  )}
                >
                  {filterable && columnFilters !== undefined && column.filterText !== undefined ? (
                    <span className="inline-flex items-center gap-1">
                      {column.header}
                      <ColumnFilterMenu
                        label={column.header}
                        options={columnFilters.options[column.header] ?? []}
                        selected={columnFilters.values[column.header]}
                        onApply={(next) => columnFilters.onChange(column.header, next)}
                      />
                    </span>
                  ) : (
                    column.header
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={keyOf(item)} className="group transition-colors hover:bg-muted/40">
                {selectionAdapter !== undefined && (
                  <TableCell className="pl-4">
                    <RowCheckbox
                      checked={selectionAdapter.selection.isSelected(item)}
                      onToggle={() => selectionAdapter.selection.toggle(item)}
                      label={selectionAdapter.rowLabel(item)}
                    />
                  </TableCell>
                )}
                {columns.map((column, index) => (
                  <TableCell
                    key={column.header}
                    className={cn(
                      index === 0 && selectionAdapter === undefined && "pl-4",
                      column.hiddenOnMobile && "hidden md:table-cell",
                      column.className,
                    )}
                  >
                    {column.cell(item)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  }

  const compact = mode === "compact";
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card" aria-label={ariaLabel}>
      {items.map((item) => (
        <li
          key={keyOf(item)}
          className={cn(
            "group flex items-center gap-3 transition-colors hover:bg-muted/30",
            compact ? "px-3 py-1.5" : "px-3.5 py-3",
          )}
        >
          {selectionAdapter !== undefined && (
            <RowCheckbox
              checked={selectionAdapter.selection.isSelected(item)}
              onToggle={() => selectionAdapter.selection.toggle(item)}
              label={selectionAdapter.rowLabel(item)}
              className="shrink-0"
            />
          )}
          {compact ? renderCompact(item) : renderCard(item)}
        </li>
      ))}
    </ul>
  );
}
