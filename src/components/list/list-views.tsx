"use client";

import type { Key, ReactNode } from "react";
import { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { ListMode } from "./list-prefs";
import { pageSelectState, RowCheckbox, togglePage, type ListSelection } from "./list-selection";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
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
  /** Text representation for the per-column filter (iteration #23). A
   *  column WITH filterText renders a filter input under its header in the
   *  table mode; card/compact modes keep their own search affordances. */
  filterText?: (item: T) => string;
}

/** Per-column filter state wired into ListView's table header. */
export interface ColumnFiltersState {
  values: Record<string, string>;
  onChange: (header: string, next: string) => void;
}

/**
 * Column filtering hook (iteration #23): the caller describes each column's
 * plain-text projection (filterText); the hook keeps the per-column inputs'
 * state and filters the rows by case-insensitive substring matches. All
 * active filters AND together. Keyed by header — headers are unique per list.
 */
export function useColumnFilters<T>(
  items: readonly T[],
  columns: readonly { header: string; filterText?: (item: T) => string }[],
): { filtered: readonly T[]; filters: ColumnFiltersState; activeCount: number } {
  const [values, setValues] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const needles: { needle: string; textOf: (item: T) => string }[] = [];
    for (const column of columns) {
      if (column.filterText === undefined) continue;
      const raw = values[column.header];
      const needle = raw?.trim().toLowerCase() ?? "";
      if (needle.length > 0) needles.push({ needle, textOf: column.filterText });
    }
    if (needles.length === 0) return items;
    return items.filter((item) => needles.every(({ needle, textOf }) => textOf(item).toLowerCase().includes(needle)));
  }, [items, columns, values]);

  const onChange = useCallback((header: string, next: string) => {
    setValues((prev) => ({ ...prev, [header]: next }));
  }, []);

  const activeCount = Object.values(values).filter((value) => value.trim().length > 0).length;

  return { filtered, filters: { values, onChange }, activeCount };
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
  /** Per-column filter inputs (table mode only). Filter the rows on the
   *  caller side with useColumnFilters and pass the state through. */
  columnFilters?: ColumnFiltersState;
}) {
  const tList = useTranslations("list");
  const filterAriaLabel = tList("filterColumn");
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
                  {column.header}
                </TableHead>
              ))}
            </TableRow>
            {filterable && (
              <TableRow className="bg-muted/25 hover:bg-muted/25">
                {selectionAdapter !== undefined && <TableHead className="w-10" />}
                {columns.map((column, index) => (
                  <TableHead
                    key={column.header}
                    className={cn(
                      "py-1.5",
                      index === 0 && selectionAdapter === undefined && "pl-4",
                      column.hiddenOnMobile && "hidden md:table-cell",
                    )}
                  >
                    {column.filterText !== undefined ? (
                      <Input
                        value={columnFilters.values[column.header] ?? ""}
                        onChange={(event) => columnFilters.onChange(column.header, event.target.value)}
                        placeholder={column.header}
                        aria-label={`${column.header} — ${filterAriaLabel}`}
                        type="search"
                        className="h-8 border-input bg-background"
                      />
                    ) : null}
                  </TableHead>
                ))}
              </TableRow>
            )}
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
