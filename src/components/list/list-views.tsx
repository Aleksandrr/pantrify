"use client";

import type { Key, ReactNode } from "react";
import type { ListMode } from "./list-prefs";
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
}) {
  if (mode === "table") {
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
