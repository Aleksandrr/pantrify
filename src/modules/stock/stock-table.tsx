"use client";

/**
 * Табличный режим склада (разрез stock-overview.tsx, итерация #27):
 * собственная таблица со строкой колоночных фильтров и выбором страницы.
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
import { useDecimalPlaces } from "@/modules/settings/use-user-settings";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** One column-filter input under the stock table header (iteration #24) —
 *  the same look and a11y wiring as the shared ListView filter row. */
function ColumnFilterInput({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (next: string) => void;
  label: string;
}) {
  const tList = useTranslations("list");
  return (
    <Input
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={label}
      aria-label={`${label} — ${tList("filterColumn")}`}
      type="search"
      className="h-8 border-input bg-background"
    />
  );
}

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
            <TableHead>{t("colProduct")}</TableHead>
            <TableHead className="text-right">{t("colAmount")}</TableHead>
            <TableHead>{t("colDue")}</TableHead>
            <TableHead className="hidden md:table-cell">{t("colLocation")}</TableHead>
            <TableHead className="hidden text-right lg:table-cell">{t("colValue")}</TableHead>
            <TableHead className="w-24" aria-label={tCommon("done")} />
          </TableRow>
          {/* Column filters (iteration #24) — mirrors the shared
              ListView filter row: inputs under the text columns. */}
          <TableRow className="bg-muted/25 hover:bg-muted/25">
            <TableHead className="w-10" />
            <TableHead className="py-1.5">
              <ColumnFilterInput
                value={columnFilters.values[t("colProduct")] ?? ""}
                onChange={(next) => columnFilters.onChange(t("colProduct"), next)}
                label={t("colProduct")}
              />
            </TableHead>
            <TableHead className="py-1.5" />
            <TableHead className="py-1.5">
              <ColumnFilterInput
                value={columnFilters.values[t("colDue")] ?? ""}
                onChange={(next) => columnFilters.onChange(t("colDue"), next)}
                label={t("colDue")}
              />
            </TableHead>
            <TableHead className="hidden py-1.5 md:table-cell">
              <ColumnFilterInput
                value={columnFilters.values[t("colLocation")] ?? ""}
                onChange={(next) => columnFilters.onChange(t("colLocation"), next)}
                label={t("colLocation")}
              />
            </TableHead>
            <TableHead className="hidden py-1.5 lg:table-cell" />
            <TableHead />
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
