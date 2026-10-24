"use client";

import { useCallback, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ChevronDown, ChevronUp, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Click-to-sort for table headers (iteration #37): like in Excel, the header
 * itself is the control — clicking it cycles ascending → descending → back
 * to the list's own order. The active direction shows as a chevron next to
 * the label; sortable-but-idle columns carry a faded two-way chevron so the
 * affordance is discoverable on touch too (no hover there).
 *
 * Projections: strings compare through a numeric-aware collator («Кефир 2»
 * before «Кефир 10»), numbers numerically, dates as ISO strings. null /
 * undefined sink to the END in BOTH directions (Excel puts blanks last).
 */

export type SortDir = "asc" | "desc";

export interface ColumnSort {
  header: string;
  dir: SortDir;
}

export interface SortableColumn<T> {
  header: string;
  /** Comparable projection of the row for this column. */
  sortValue?: (item: T) => string | number | null | undefined;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/** Direction-aware comparison with blank-sinking. Exported for unit tests. */
export function compareBySortValue(
  a: string | number | null | undefined,
  b: string | number | null | undefined,
  dir: SortDir,
): number {
  const aBlank = a === null || a === undefined;
  const bBlank = b === null || b === undefined;
  // Blanks always sink to the end — even in desc, like Excel's blanks.
  if (aBlank && bBlank) return 0;
  if (aBlank) return 1;
  if (bBlank) return -1;
  const cmp =
    typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
  return dir === "asc" ? cmp : -cmp;
}

/**
 * Sorting state over a (usually already column-filtered) list. The caller
 * paginates `sorted` and feeds the pagination resetKey with `sortKey` so a
 * sort change lands the user on page 1.
 */
export function useListSort<T>(
  items: readonly T[],
  columns: readonly SortableColumn<T>[],
): { sorted: readonly T[]; sort: ColumnSort | null; toggle: (header: string) => void; sortKey: string } {
  const [sort, setSort] = useState<ColumnSort | null>(null);

  /** asc → desc → reset (the list's own order). */
  const toggle = useCallback((header: string) => {
    setSort((prev) => {
      if (prev?.header === header) {
        return prev.dir === "asc" ? { header, dir: "desc" } : null;
      }
      return { header, dir: "asc" };
    });
  }, []);

  const sorted = useMemo(() => {
    if (sort === null) return items;
    const valueOf = columns.find((column) => column.header === sort.header)?.sortValue;
    if (valueOf === undefined) return items;
    const copy = [...items];
    copy.sort((a, b) => compareBySortValue(valueOf(a), valueOf(b), sort.dir));
    return copy;
  }, [items, columns, sort]);

  const sortKey = sort === null ? "" : `${sort.header}:${sort.dir}`;
  return { sorted, sort, toggle, sortKey };
}

/** The clickable header label with its direction chevron. */
export function SortableHeaderButton({
  label,
  active,
  dir,
  onClick,
}: {
  label: string;
  /** Whether THIS column currently drives the sort. */
  active: boolean;
  dir: SortDir;
  onClick: () => void;
}) {
  const tList = useTranslations("list");
  const state = active ? (dir === "asc" ? tList("sortAsc") : tList("sortDesc")) : tList("sortColumn");
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} — ${state}`}
      title={state}
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1 py-0.5 -mx-1 text-left transition-colors",
        "hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-ring",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      {label}
      {active ? (
        dir === "asc" ? (
          <ChevronUp className="size-3.5 shrink-0" aria-hidden />
        ) : (
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        )
      ) : (
        <ChevronsUpDown className="size-3 shrink-0 opacity-50" aria-hidden />
      )}
    </button>
  );
}

/** aria-sort for a <th> whose column can sort (null when not sortable). */
export function ariaSortOf(
  column: { header?: string; sortValue?: unknown },
  sort: ColumnSort | null,
): "ascending" | "descending" | "none" | undefined {
  if (column.sortValue === undefined) return undefined;
  if (sort === null || sort.header !== column.header) return "none";
  return sort.dir === "asc" ? "ascending" : "descending";
}
