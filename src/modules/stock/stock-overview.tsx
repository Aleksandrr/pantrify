"use client";

import { ListPlus, PackagePlus, Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  useCurrency,
  useLocations,
  useProductGroups,
  useQuantityUnits,
  useStock,
  useStockProduct,
  useVolatileStock,
} from "./use-stock";
import {
  type DueStatus,
  type StockFilterStatus,
  type StockSort,
  dueStatusOfItem,
  filterStock,
  sortStock,
} from "@/lib/stock-logic";
import { translateGrocyError } from "@/lib/grocy/errors";
import { volatileCounts } from "@/lib/grocy";
import { downloadXlsx } from "@/lib/xlsx";
import { settingNumber, useDecimalPlaces, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { useAddShoppingItem, useShoppingLists } from "@/modules/shopping/use-shopping";
import { useProductConversions } from "@/modules/master-data/use-master-data";
import type { StockStatusParam } from "@/components/app-shell/view-router";
import { LabeledSelect } from "@/components/list/list-filters";
import { StatusChips } from "@/components/list/status-chips";
import {
  BulkActionBar,
  pageSelectState,
  togglePage,
  useListSelection,
} from "@/components/list/list-selection";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { useColumnFilters } from "@/components/list/list-views";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { StockCard, StockCompactRow, StockRow } from "./stock-rows";
import { EmptyPantryIllustration } from "@/components/illustrations/illustrations";
import { ProductFormDialog } from "@/modules/master-data/master-data-dialogs";
import { PurchaseDialog } from "./stock-dialogs";

interface StockOverviewProps {
  onOpenProduct: (productId: number) => void;
  /** Pre-applied status filter (?status= — the dashboard deep-link). */
  initialStatus?: StockStatusParam;
}

export interface StockItemView {
  productId: number;
  name: string;
  amount: number;
  amountOpened: number;
  belowMin: boolean;
  qu: string;
  dueStatus: DueStatus;
  dueDate: string | null;
  location: string;
  value: number | null;
  currency: string;
}

export function StockOverview({ onOpenProduct, initialStatus = "all" }: StockOverviewProps) {
  const t = useTranslations("stock");
  const tCommon = useTranslations("common");
  const tList = useTranslations("list");
  const locale = useLocale();
  const currency = useCurrency();
  const { data: userSettings } = useUserSettings();
  const decimals = useDecimalPlaces();
  const dueSoonDays = Math.max(0, settingNumber(userSettings, "stock_due_soon_days", 5));

  const { data: stock, isLoading, isError, error, refetch } = useStock();
  const { data: volatile } = useVolatileStock();
  const { data: locations } = useLocations();
  const { data: groups } = useProductGroups();
  const { data: quantityUnits } = useQuantityUnits();
  const { data: conversions } = useProductConversions();

  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [createName, setCreateName] = useState<string | null>(null);
  const [locationId, setLocationId] = useState<string>("all");
  const [groupId, setGroupId] = useState<string>("all");
  const [status, setStatus] = useState<StockFilterStatus>(initialStatus);
  const [sort, setSort] = useState<StockSort>("product");

  // Column filters (iteration #24): the stock table keeps its own layout, so
  // the shared useColumnFilters drives text inputs under the header row —
  // same behavior as the other lists (AND, case-insensitive substring).
  const stockFilterColumns = useMemo(
    () => [
      { header: t("colProduct"), filterText: (item: StockItemView) => item.name },
      { header: t("colDue"), filterText: (item: StockItemView) => item.dueDate ?? "" },
      { header: t("colLocation"), filterText: (item: StockItemView) => item.location },
    ],
    [t],
  );

  // Bulk selection (iteration #12): «В покупки» for the checked rows. Lives
  // after the column filters so its resetKey can include their values —
  // hiding rows via a filter drops the selection instead of keeping it
  // invisibly.
  const { data: shoppingLists } = useShoppingLists();
  const addToShoppingList = useAddShoppingItem();

  // Display settings (iteration #11): the stock list defaults to the classic
  // table (its pre-existing desktop look), with cards and a compact list one
  // tap away — plus pagination with a page size, like Grocy's data tables.
  const prefs = useListPrefs("stock", { mode: "table" });

  const today = useMemo(() => new Date(), []);

  const quName = useMemo(() => {
    const map = new Map<number, string>();
    for (const qu of quantityUnits ?? []) map.set(qu.id, qu.name);
    return (id: number | null) => (id !== null ? (map.get(id) ?? "") : "");
  }, [quantityUnits]);

  const locationName = useMemo(() => {
    const map = new Map<number, string>();
    for (const loc of locations ?? []) map.set(loc.id, loc.name);
    return (id: number | null) => (id !== null ? (map.get(id) ?? "") : "");
  }, [locations]);

  const items: StockItemView[] = useMemo(() => {
    if (!stock) return [];
    const filtered = filterStock(
      stock,
      {
        search,
        locationId: locationId === "all" ? null : Number(locationId),
        groupId: groupId === "all" ? null : Number(groupId),
        status,
      },
      today,
      dueSoonDays,
    );
    return sortStock(filtered, sort, today).map((item) => ({
      productId: item.product_id,
      name: item.product.name,
      amount: item.amount,
      amountOpened: item.amount_opened,
      belowMin: item.amount < item.product.min_stock_amount,
      qu: quName(item.product.qu_id_stock),
      dueStatus: dueStatusOfItem(item, today, dueSoonDays),
      dueDate: item.best_before_date,
      location: locationName(item.product.location_id),
      value: item.value,
      currency,
    }));
  }, [stock, search, locationId, groupId, status, sort, today, quName, locationName, currency, dueSoonDays]);

  const { filtered: filteredItems, filters: columnFilters } = useColumnFilters(items, stockFilterColumns);
  const columnFilterReset = JSON.stringify(columnFilters.values);

  const selection = useListSelection<StockItemView>(
    (item) => item.productId,
    `${search}|${locationId}|${groupId}|${status}|${sort}|${columnFilterReset}`,
  );
  const canAddToList = usePermissions().can("SHOPPINGLIST_ITEMS_ADD");

  const paged = usePagedItems(filteredItems, prefs.pageSize, `${search}|${locationId}|${groupId}|${status}|${sort}|${columnFilterReset}`);

  // Chip counts: the old stat cards, now filters (iteration #13).
  const vc = volatile !== undefined ? volatileCounts(volatile) : null;
  const openedCount = useMemo(() => (stock ?? []).filter((item) => item.amount_opened > 0).length, [stock]);

  // Inline product creation (iteration #13): «Создать продукт «имя»» right in
  // the stock search — after saving, the purchase dialog opens so the product
  // actually lands in the table.
  const [purchaseTargetId, setPurchaseTargetId] = useState<number | null>(null);
  const { data: purchaseProduct } = useStockProduct(purchaseTargetId ?? 0);

  // Bulk «В покупки»: one item per selected product into the first list
  // (the same destination as the product card's add-to-list action).
  const bulkAddToList = (): void => {
    const listId = shoppingLists?.[0]?.id;
    if (listId === undefined || stock === undefined) return;
    for (const item of filteredItems) {
      if (!selection.isSelected(item)) continue;
      const source = stock.find((row) => row.product_id === item.productId);
      if (source === undefined) continue;
      addToShoppingList.mutate({
        listId,
        productId: item.productId,
        amount: 1,
        quId: source.product.qu_id_purchase,
        note: null,
        productName: item.name,
      });
    }
    selection.clear();
  };

  if (isError) {
    const message = translateGrocyError(error, tCommon);
    return (
      <Alert variant="destructive" className="mt-8">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{message}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <section aria-label={tCommon("search")} className="flex flex-col gap-2 lg:flex-row lg:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground" aria-hidden>
            {tCommon("search")}
          </span>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("searchPlaceholder")}
              className="pl-9"
              aria-label={tCommon("search")}
              type="search"
              autoComplete="off"
              onFocus={() => setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
            />
            {searchOpen && search.trim().length > 0 && (
              <div className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg">
                <button
                  type="button"
                  onClick={() => setCreateName(search.trim())}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  <PackagePlus className="size-4 shrink-0" aria-hidden />
                  {t("createProductInline", { name: search.trim() })}
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:items-end">
          <LabeledSelect
            label={t("filterLocation")}
            value={locationId}
            onChange={setLocationId}
            allLabel={tCommon("all")}
            options={(locations ?? []).map((loc) => ({ value: String(loc.id), label: loc.name }))}
          />
          <LabeledSelect
            label={t("filterGroup")}
            value={groupId}
            onChange={setGroupId}
            allLabel={tCommon("all")}
            options={(groups ?? []).map((group) => ({ value: String(group.id), label: group.name }))}
          />
          <LabeledSelect
            label={t("sort")}
            value={sort}
            onChange={(value) => setSort(value as StockSort)}
            options={[
              { value: "product", label: t("sortByProduct") },
              { value: "due", label: t("sortByDue") },
              { value: "amount", label: t("sortByAmount") },
            ]}
          />
          <div className="col-span-2 flex justify-end sm:col-span-1 lg:col-span-1">
            <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
          </div>
        </div>
      </section>

      {/* Status quick filters with counts — the mini-dashboard replacement:
          every number is now a filter chip (iteration #13). */}
      <StatusChips
        label={t("filterStatus")}
        value={status}
        onChange={(value) => setStatus(value as StockFilterStatus)}
        chips={[
          { value: "all", label: t("statusAll"), count: stock?.length ?? 0 },
          { value: "due_soon", label: t("statusDueSoon"), count: vc?.due ?? 0 },
          { value: "overdue", label: t("statusOverdue"), count: vc?.overdue ?? 0 },
          { value: "below_min", label: t("statusBelowMin"), count: vc?.missing ?? 0 },
          { value: "opened", label: t("statusOpened"), count: openedCount },
        ]}
      />

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          const rows = filteredItems.filter((item) => selection.isSelected(item));
          void downloadXlsx(
            [
              {
                name: t("title"),
                rows: [
                  [t("colProduct"), t("colAmount"), t("colDue"), t("colLocation"), t("colValue")],
                  ...rows.map((item) => [item.name, item.amount, item.dueDate ?? "", item.location, item.value ?? 0]),
                ],
              },
            ],
            `${t("title")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canAddToList && (
          <Button type="button" size="sm" disabled={addToShoppingList.isPending || (shoppingLists ?? []).length === 0} onClick={bulkAddToList}>
            <ListPlus className="size-4" aria-hidden />
            {t("bulkAddToList")}
          </Button>
        )}
      </BulkActionBar>

      {/* Empty state only when the TOP filters (search/selects/status) empty
          the list — column-filtered-empty keeps the table (and its filter
          inputs) on screen, exactly like the shared ListView lists. */}
      {isLoading ? (
        <div className="space-y-2" aria-busy="true" aria-label={tCommon("loading")}>
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          {stock !== undefined && stock.length === 0 ? (
            <EmptyPantryIllustration className="mx-auto h-36 w-56" />
          ) : null}
          <p className="text-sm font-medium">{stock !== undefined && stock.length > 0 ? tCommon("empty") : t("empty")}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {prefs.mode === "table" && (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/50 hover:bg-muted/50">
                    <TableHead className="w-10 pl-4">
                      <Checkbox
                        checked={(() => {
                          const state = pageSelectState(paged.pageItems, selection);
                          return state.indeterminate ? "indeterminate" : state.checked;
                        })()}
                        onCheckedChange={() => togglePage(paged.pageItems, selection)}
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
                  {paged.pageItems.map((item) => (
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
          )}

          {prefs.mode === "cards" && (
            <ul className="space-y-2" aria-label={t("title")}>
              {paged.pageItems.map((item) => (
                <StockCard
                  key={item.productId}
                  item={item}
                  onOpen={onOpenProduct}
                  locale={locale}
                  decimals={decimals}
                  selected={selection.isSelected(item)}
                  onToggle={() => selection.toggle(item)}
                />
              ))}
            </ul>
          )}

          {prefs.mode === "compact" && (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card" aria-label={t("title")}>
              {paged.pageItems.map((item) => (
                <StockCompactRow
                  key={item.productId}
                  item={item}
                  onOpen={onOpenProduct}
                  locale={locale}
                  decimals={decimals}
                  selected={selection.isSelected(item)}
                  onToggle={() => selection.toggle(item)}
                />
              ))}
            </ul>
          )}

          <ListPagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPage={paged.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
          <p className="sr-only" aria-live="polite">
            {tList("range", { from: paged.from, to: paged.to, total: paged.total })}
          </p>
        </div>
      )}

      {createName !== null && (
        <ProductFormDialog
          product={null}
          defaultName={createName}
          groups={groups ?? []}
          locations={locations ?? []}
          units={quantityUnits ?? []}
          conversions={conversions ?? []}
          onSaved={(productId) => {
            // Chain: straight into the purchase dialog so the new product
            // actually lands in the stock table.
            setPurchaseTargetId(productId);
          }}
          onClose={() => setCreateName(null)}
        />
      )}
      {purchaseTargetId !== null && purchaseProduct !== undefined && (
        <PurchaseDialog
          key={purchaseTargetId}
          product={purchaseProduct}
          onClose={() => setPurchaseTargetId(null)}
        />
      )}
    </div>
  );
}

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
