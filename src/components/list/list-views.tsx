"use client";

import type { Key, ReactNode } from "react";
import { useCallback, useMemo, useState } from "react";
import type { ListMode } from "./list-prefs";
import { ColumnFilterMenu, isDateRange, type DateRange } from "./column-filter-menu";
import { SortableHeaderButton, ariaSortOf, type ColumnSort } from "./list-sorting";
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
 *
 * Iteration #59: optional `onRowActivate` — the whole row (table <tr> /
 * card <li>) opens the record instead of only the title text. Mirrors
 * Grocy's own tables and makes the record detail (and its «История»
 * journal) discoverable on desktop, where the plain-text title gave no
 * click affordance. Inner controls stop propagation on their own: the
 * selection checkbox already does; the caller's action buttons must too.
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
  /** ISO date (yyyy-mm-dd) projection for DATE columns (iteration #36):
   *  the popup becomes a day/range picker (presets + От/До) instead of the
   *  value list. null = «без даты» («Бессрочно»). Mutually exclusive with
   *  filterText — a column declares exactly one filter flavor. */
  filterDate?: (item: T) => string | null;
  /** Comparable projection for click-to-sort (iteration #37): the header
   *  becomes a button — asc → desc → the list's own order. Strings compare
   *  through a numeric-aware collator, numbers numerically, null sinks to
   *  the end. Dates project as ISO strings (sorts chronologically). */
  sortValue?: (item: T) => string | number | null | undefined;
}

/** One column's filter state: a value selection (Excel AutoFilter) or a
 *  date range (iteration #36). An ABSENT key = «все» (no filter). */
export type ColumnFilterValue = readonly string[] | DateRange;

/** Per-column filter state wired into ListView's table header. */
export interface ColumnFiltersState {
  values: Record<string, ColumnFilterValue>;
  /** Unique sorted values per filterText column — the popup's checkbox list. */
  options: Record<string, readonly string[]>;
  /** Set the selection/range for a column; an empty value resets to «все». */
  onChange: (header: string, next: ColumnFilterValue | null) => void;
}

/**
 * Column filtering hook (iteration #23, Excel AutoFilter since #35, date
 * ranges since #36): the caller describes each column's projection —
 * filterText (display-ready cell value) for value selection or filterDate
 * (ISO date / null) for day-range filtering. The hook collects the unique
 * values (options) for value columns and keeps the per-column selection /
 * range. A row survives while EVERY active column passes (AND). Keyed by
 * header — headers are unique per list.
 */
export function useColumnFilters<T>(
  items: readonly T[],
  columns: readonly {
    header: string;
    filterText?: (item: T) => string;
    filterDate?: (item: T) => string | null;
 }[],
): { filtered: readonly T[]; filters: ColumnFiltersState; activeCount: number } {
  const [values, setValues] = useState<Record<string, ColumnFilterValue>>({});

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
    const selectors: ((item: T) => boolean)[] = [];
    for (const column of columns) {
      const value = values[column.header];
      if (value === undefined) continue;
      if (isDateRange(value)) {
        if (value.blank === true) {
          const dateOf = column.filterDate;
          if (dateOf === undefined) continue;
          selectors.push((item) => dateOf(item) === null);
        } else if (value.from !== null || value.to !== null) {
          const dateOf = column.filterDate;
          if (dateOf === undefined) continue;
          selectors.push((item) => {
            const date = dateOf(item);
            if (date === null) return false;
            if (value.from !== null && date < value.from) return false;
            if (value.to !== null && date > value.to) return false;
            return true;
          });
        }
      } else if (value.length > 0) {
        const textOf = column.filterText;
        if (textOf === undefined) continue;
        const allowed = new Set(value);
        selectors.push((item) => allowed.has(textOf(item)));
      }
    }
    if (selectors.length === 0) return items;
    return items.filter((item) => selectors.every((passes) => passes(item)));
  }, [items, columns, values]);

  const onChange = useCallback((header: string, next: ColumnFilterValue | null) => {
    setValues((prev) => {
      const empty =
        next === null || (Array.isArray(next) ? next.length === 0 : isDateRange(next) && next.blank !== true && next.from === null && next.to === null);
      if (empty) {
        const { [header]: _dropped, ...rest } = prev;
        return rest;
      }
      return { ...prev, [header]: next };
    });
  }, []);

  const activeCount = Object.values(values).filter((value) => {
    if (Array.isArray(value)) return value.length > 0;
    if (isDateRange(value)) return value.blank === true || value.from !== null || value.to !== null;
    return false;
  }).length;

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
  sort,
  onSortToggle,
  onRowActivate,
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
  /** Click-to-sort state (iteration #37, table mode only): build with
   *  useListSort on the caller side — it must wrap the SAME items this
   * list receives (already sorted, already column-filtered). */
  sort?: ColumnSort | null;
  onSortToggle?: (header: string) => void;
  /** Open the row's detail on a click anywhere in the row (iteration #59).
   *  Omit to keep rows inert (every current consumer except assets). */
  onRowActivate?: (item: T) => void;
}) {
  if (mode === "table") {
    const filterable =
      columnFilters !== undefined && columns.some((column) => column.filterText !== undefined || column.filterDate !== undefined);
    const sortable =
      onSortToggle !== undefined && columns.some((column) => column.sortValue !== undefined);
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
              {columns.map((column, index) => {
                const menu =
                  filterable && columnFilters !== undefined && column.filterText !== undefined ? (
                    <ColumnFilterMenu
                      label={column.header}
                      options={columnFilters.options[column.header] ?? []}
                      selected={
                        isDateRange(columnFilters.values[column.header])
                          ? undefined
                          : (columnFilters.values[column.header] as readonly string[] | undefined)
                      }
                      onApply={(next) => columnFilters.onChange(column.header, next)}
                    />
                  ) : filterable && columnFilters !== undefined && column.filterDate !== undefined ? (
                    <ColumnFilterMenu
                      label={column.header}
                      selectedDate={
                        isDateRange(columnFilters.values[column.header])
                          ? (columnFilters.values[column.header] as DateRange)
                          : undefined
                      }
                      onApplyDate={(next) => columnFilters.onChange(column.header, next)}
                    />
                  ) : null;
                return (
                  <TableHead
                    key={column.header}
                    aria-sort={ariaSortOf(column, sort ?? null)}
                    className={cn(
                      index === 0 && selectionAdapter === undefined && "pl-4",
                      column.hiddenOnMobile && "hidden md:table-cell",
                      column.className,
                    )}
                  >
                    {sortable && onSortToggle !== undefined && column.sortValue !== undefined ? (
                      <span className="inline-flex items-center gap-1">
                        <SortableHeaderButton
                          label={column.header}
                          active={sort?.header === column.header}
                          dir={sort?.header === column.header ? sort.dir : "asc"}
                          onClick={() => onSortToggle(column.header)}
                        />
                        {menu}
                      </span>
                    ) : menu !== null ? (
                      <span className="inline-flex items-center gap-1">
                        {column.header}
                        {menu}
                      </span>
                    ) : (
                      column.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow
                key={keyOf(item)}
                // Iteration #59: the row itself opens the record (Grocy-like);
                // the checkbox stops its own clicks, the caller's row action
                // buttons must stopPropagation (they do — asset-table).
                onClick={onRowActivate === undefined ? undefined : () => onRowActivate(item)}
                className={cn(
                  "group transition-colors hover:bg-muted/40",
                  onRowActivate !== undefined && "cursor-pointer",
                )}
              >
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
          onClick={onRowActivate === undefined ? undefined : () => onRowActivate(item)}
          className={cn(
            "group flex items-center gap-3 transition-colors hover:bg-muted/30",
            compact ? "px-3 py-1.5" : "px-3.5 py-3",
            onRowActivate !== undefined && "cursor-pointer",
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
