"use client";

/**
 * Табличный режим склада (разрез stock-overview.tsx, итерация #27):
 * собственная таблица с Excel-фильтрами в заголовках (итерация #35)
 * и выбором страницы.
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
import { ColumnFilterMenu } from "@/components/list/column-filter-menu";
import { useDecimalPlaces } from "@/modules/settings/use-user-settings";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export function StockTableSection({
  items,
  selection,
  columnFilters,
  onOpenProduct,
  locale,
  decimals,
  t,
  tCommon,
}: {
  items: StockItemView[];
  selection: ListSelection<StockItemView>;
  columnFilters: ReturnType<typeof useColumnFilters<StockItemView>>["filters"];
  onOpenProduct: (productId: number) => void;
  locale: string;
  decimals: ReturnType<typeof useDecimalPlaces>;
  t: ReturnType<typeof useTranslations>;
  tCommon: ReturnType<typeof useTranslations>;
}) {
  const tList = useTranslations("list");
  const filterHead = (label: string) => (
    <span className="inline-flex items-center gap-1">
      {label}
      <ColumnFilterMenu
        label={label}
        options={columnFilters.options[label] ?? []}
        selected={columnFilters.values[label]}
        onApply={(next) => columnFilters.onChange(label, next)}
      />
    </span>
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
            <TableHead>{filterHead(t("colProduct"))}</TableHead>
            <TableHead className="text-right">{t("colAmount")}</TableHead>
            <TableHead>{filterHead(t("colDue"))}</TableHead>
            <TableHead className="hidden md:table-cell">{filterHead(t("colLocation"))}</TableHead>
            <TableHead className="hidden text-right lg:table-cell">{t("colValue")}</TableHead>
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
