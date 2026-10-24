"use client";

/**
 * Табличный режим склада (разрез stock-overview.tsx, итерация #27):
 * собственная таблица с Excel-фильтрами в заголовках (итерация #35)
 * и выбором страницы. Итерация #37: заголовки сортируют по клику —
 * Продукт/Кол-во/Срок/Место/Значение, asc → desc → свой порядок списка.
 */

import { useTranslations } from "next-intl";
import type { StockItemView } from "./stock-overview";
import { StockRow } from "./stock-rows";
import {
  pageSelectState,
  togglePage,
  type ListSelection,
} from "@/components/list/list-selection";
import { useColumnFilters } from "@/components/list/list-views";
import { ColumnFilterMenu, isDateRange, type DateRange } from "@/components/list/column-filter-menu";
import { SortableHeaderButton, ariaSortOf, type ColumnSort } from "@/components/list/list-sorting";
import { useDecimalPlaces } from "@/modules/settings/use-user-settings";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function StockTableSection({
  items,
  selection,
  columnFilters,
  sort,
  onSortToggle,
  onOpenProduct,
  locale,
  decimals,
  t,
  tCommon,
}: {
  items: StockItemView[];
  selection: ListSelection<StockItemView>;
  columnFilters: ReturnType<typeof useColumnFilters<StockItemView>>["filters"];
  /** Click-to-sort state (iteration #37) — same labels as the table headers. */
  sort: ColumnSort | null;
  onSortToggle: (header: string) => void;
  onOpenProduct: (productId: number) => void;
  locale: string;
  decimals: ReturnType<typeof useDecimalPlaces>;
  t: ReturnType<typeof useTranslations>;
  tCommon: ReturnType<typeof useTranslations>;
}) {
  const tList = useTranslations("list");

  /** Header cell = sortable label + (for filterable columns) the funnel. */
  const head = (
    label: string,
    opts: { filterValues?: boolean; filterDate?: boolean; className?: string } = {},
  ) => (
    <TableHead aria-sort={ariaSortOf({ header: label, sortValue: true }, sort)} className={opts.className}>
      <span className="inline-flex items-center gap-1">
        <SortableHeaderButton
          label={label}
          active={sort?.header === label}
          dir={sort?.header === label ? sort.dir : "asc"}
          onClick={() => onSortToggle(label)}
        />
        {opts.filterValues && (
          <ColumnFilterMenu
            label={label}
            options={columnFilters.options[label] ?? []}
            selected={isDateRange(columnFilters.values[label]) ? undefined : (columnFilters.values[label] as readonly string[] | undefined)}
            onApply={(next: readonly string[]) => columnFilters.onChange(label, next)}
          />
        )}
        {opts.filterDate && (
          <ColumnFilterMenu
            label={label}
            selectedDate={isDateRange(columnFilters.values[label]) ? (columnFilters.values[label] as DateRange) : undefined}
            onApplyDate={(next: DateRange) => columnFilters.onChange(label, next)}
          />
        )}
      </span>
    </TableHead>
  );

  return (
    <div className="overflow-x-auto rounded-xl border">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50 hover:bg-muted/50">
            <TableHead className="w-10 pl-4">
              <Checkbox
                checked={(() => {
                  const state = pageSelectState(items, selection);
                  return state.indeterminate ? "indeterminate" : state.checked;
                })()}
                onCheckedChange={() => togglePage(items, selection)}
                aria-label={tList("selectAll")}
              />
            </TableHead>
            {head(t("colProduct"), { filterValues: true })}
            {head(t("colAmount"), { className: "text-right" })}
            {head(t("colDue"), { filterDate: true })}
            {head(t("colLocation"), { filterValues: true, className: "hidden md:table-cell" })}
            {head(t("colValue"), { className: "hidden text-right lg:table-cell" })}
            <TableHead className="w-24" aria-label={tCommon("done")} />
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <StockRow
              key={item.productId}
              item={item}
              onOpen={onOpenProduct}
              locale={locale}
              decimals={decimals}
              selected={selection.isSelected(item)}
              onToggle={() => selection.toggle(item)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
