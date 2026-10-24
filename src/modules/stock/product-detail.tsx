"use client";

import { ArrowLeft, ArrowLeftRight, ClipboardList, Minus, PackageOpen, Plus, ShoppingBasket } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useMemo, useState } from "react";
import { useCurrency, useLocations, useProductGroups, useQuantityUnits, useStockProduct, useStockProductEntries, useStores, usePriceHistory } from "./use-stock";
import { useAddShoppingItem } from "@/modules/shopping/use-shopping";
import { AddToListDialog } from "@/modules/shopping/add-to-list-dialog";
import { useProductObject } from "@/modules/master-data/use-master-data";
import { useEntityUserfields } from "@/modules/master-data/use-custom-data";
import { ConsumeDialog, InventoryDialog, OpenDialog, PurchaseDialog, TransferDialog } from "./stock-dialogs";
import { usePermissions } from "@/modules/user/use-permissions";
import { DueBadge, ValueText } from "./stock-ui";
import { isNeverDue } from "@/lib/stock-logic";
import { formatAmount, formatPrice, formatShortDate } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { grocyPictureUrl } from "@/lib/grocy/file-url";
import { SortableHeaderButton, useListSort, ariaSortOf, type ColumnSort } from "@/components/list/list-sorting";
import { PriceChart } from "./price-chart";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { PriceHistoryEntry, StockEntry } from "@/lib/grocy/schemas/stock";

type ActionKind = "purchase" | "consume" | "inventory" | "transfer" | "open";

interface ProductDetailProps {
  productId: number;
  onBack: () => void;
}

/**
 * Product card (iteration #36): three tabs — Обзор (info + actions),
 * Партии (purchase history of the stock entries: bought — price — amount —
 * best before), История цен (moved out of the overview per the user
 * request). The tab row keeps the page short: the overview stays scannable
 * while the tables live one click away.
 */
export function ProductDetail({ productId, onBack }: ProductDetailProps) {
  const t = useTranslations("product");
  const tStock = useTranslations("stock");
  const locale = useLocale();
  const tD = useTranslations("dialogs");
  const { can } = usePermissions();
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const { data: product, isLoading, isError, error, refetch } = useStockProduct(productId);
  const { data: entries } = useStockProductEntries(productId);
  const { data: priceHistory } = usePriceHistory(productId);
  const { data: locations } = useLocations();
  const { data: groups } = useProductGroups();
  const { data: quantityUnits } = useQuantityUnits();
  const { data: stores } = useStores();
  const { data: productObject } = useProductObject(productId);
  const { data: productUserfields } = useEntityUserfields("products");
  const addToShoppingList = useAddShoppingItem();
  const [action, setAction] = useState<ActionKind | null>(null);
  // «В список покупок…» (итерация #23): не первый попавшийся список, а
  // выбор в модалке — существующий или новый (инлайн, без переходов).
  const [pickListOpen, setPickListOpen] = useState(false);

  const quName = (id: number | null): string => {
    if (id === null) return "";
    const qu = (quantityUnits ?? []).find((unit) => unit.id === id);
    return qu?.name ?? "";
  };
  const locationName = (id: number | null): string => {
    const loc = (locations ?? []).find((item) => item.id === id);
    return loc?.name ?? "—";
  };
  const groupName = (id: number | null): string => {
    const group = (groups ?? []).find((item) => item.id === id);
    return group?.name ?? "—";
  };
  const storeName = (id: number | null): string => {
    if (id === null) return "—";
    const store = (stores ?? []).find((item) => item.id === id);
    return store?.name ?? "—";
  };

  // Purchase history (iteration #36): newest purchase first — the table
  // answers «когда и по чем я это брал»; expired batches read at a glance
  // thanks to the due badge on the right. Iteration #37: the headers sort
  // on click — that order stays the list's own (reset) order.
  const purchaseRows = useMemo(() => {
    return [...(entries ?? [])].sort((a, b) => {
      const aDate = a.purchased_date ?? "";
      const bDate = b.purchased_date ?? "";
      if (aDate !== bDate) return bDate.localeCompare(aDate);
      return (b.best_before_date ?? "").localeCompare(a.best_before_date ?? "");
    });
  }, [entries]);

  const storeNameOf = useCallback(
    (id: number | null | undefined): string | null => {
      if (id === null || id === undefined) return null;
      const store = (stores ?? []).find((item) => item.id === id);
      return store !== undefined ? store.name : null;
    },
    [stores],
  );

  // Click-to-sort (iteration #37) for the Партии/История цен tables — the
  // same three-state cycle as every other table in the app.
  const entrySortColumns = useMemo(
    () => [
      { header: t("entryPurchased"), sortValue: (entry: StockEntry) => entry.purchased_date ?? null },
      { header: t("entryPrice"), sortValue: (entry: StockEntry) => entry.price ?? null },
      { header: t("entryAmount"), sortValue: (entry: StockEntry) => entry.amount },
      {
        header: t("entryDue"),
        sortValue: (entry: StockEntry) => (isNeverDue(entry.best_before_date, entry.due_type ?? 1) ? null : entry.best_before_date),
      },
      { header: t("entryStore"), sortValue: (entry: StockEntry) => storeNameOf(entry.shopping_location_id) },
    ],
    [t, storeNameOf],
  );
  const {
    sorted: sortedEntries,
    sort: entriesSort,
    toggle: toggleEntriesSort,
  } = useListSort(purchaseRows, entrySortColumns);

  // Price history: base order newest first; the header clicks re-sort. The
  // chart eats only the priced points (null prices stay table-only).
  const priceRows = useMemo(
    () => [...(priceHistory ?? [])].sort((a, b) => b.date.localeCompare(a.date)),
    [priceHistory],
  );
  const priceSortColumns = useMemo(
    () => [
      { header: t("phDate"), sortValue: (entry: PriceHistoryEntry) => entry.date },
      { header: t("phPrice"), sortValue: (entry: PriceHistoryEntry) => entry.price ?? null },
      { header: t("phStore"), sortValue: (entry: PriceHistoryEntry) => entry.shopping_location?.name ?? null },
    ],
    [t],
  );
  const { sorted: sortedPrices, sort: pricesSort, toggle: togglePricesSort } = useListSort(priceRows, priceSortColumns);
  const chartPoints = useMemo(
    () =>
      (priceHistory ?? [])
        .filter((entry) => entry.price !== null)
        .map((entry) => ({ date: entry.date, price: entry.price as number, store: entry.shopping_location?.name ?? null })),
    [priceHistory],
  );

  if (isError) {
    return (
      <div className="space-y-4">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ArrowLeft className="mr-1 size-4" aria-hidden />
          {tStock("title")}
        </Button>
        <Alert variant="destructive">
          <AlertTitle>{tCommon("error")}</AlertTitle>
          <AlertDescription className="flex items-center gap-3">
            <span>{translateGrocyError(error, tCommon)}</span>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>
              {tCommon("retry")}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (isLoading || !product) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  const p = product.product;
  const canOpen = !p.disable_open && product.stock_amount > product.stock_amount_opened;

  const addToList = (listId: number): void => {
    addToShoppingList.mutate({
      listId,
      productId: p.id,
      amount: 1,
      quId: p.qu_id_purchase,
      note: null,
      productName: p.name,
    });
  };

  const entryCount = purchaseRows.length;
  const priceCount = priceHistory?.length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={onBack} aria-label={tStock("title")}>
          <ArrowLeft className="size-5" aria-hidden />
        </Button>
        <h2 className="min-w-0 flex-1 truncate text-xl font-bold">{p.name}</h2>
        <span className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-sm font-bold tabular-nums text-primary">
          {formatAmount(product.stock_amount)}{" "}
          <span className="font-normal">{quName(p.qu_id_stock)}</span>
        </span>
      </div>

      {product.stock_amount_opened > 0 && (
        <p className="text-sm text-muted-foreground">
          {tStock("opened")}: {formatAmount(product.stock_amount_opened)}
        </p>
      )}

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">{t("tabOverview")}</TabsTrigger>
          <TabsTrigger value="entries">
            {t("tabEntries")}
            {entryCount > 0 && (
              <span aria-hidden className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                {entryCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="prices">
            {t("tabPrices")}
            {priceCount > 0 && (
              <span aria-hidden className="ml-1.5 text-xs text-muted-foreground tabular-nums">
                {priceCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2" role="toolbar" aria-label={tCommon("done")}>
            {can("STOCK_PURCHASE") && (
              <Button onClick={() => setAction("purchase")}>
                <Plus className="mr-1.5 size-4" aria-hidden />
                {tD("purchaseTitle")}
              </Button>
            )}
            {can("STOCK_CONSUME") && (
              <Button variant="outline" onClick={() => setAction("consume")}>
                <Minus className="mr-1.5 size-4" aria-hidden />
                {tD("consumeTitle")}
              </Button>
            )}
            {can("STOCK_INVENTORY") && (
              <Button variant="outline" onClick={() => setAction("inventory")}>
                <ClipboardList className="mr-1.5 size-4" aria-hidden />
                {tD("inventoryTitle")}
              </Button>
            )}
            {can("STOCK_TRANSFER") && (
              <Button variant="outline" onClick={() => setAction("transfer")}>
                <ArrowLeftRight className="mr-1.5 size-4" aria-hidden />
                {tD("transferTitle")}
              </Button>
            )}
            {can("STOCK_OPEN") && (
              <Button variant="outline" onClick={() => setAction("open")} disabled={!canOpen}>
                <PackageOpen className="mr-1.5 size-4" aria-hidden />
                {tD("openTitle")}
              </Button>
            )}
            {can("SHOPPINGLIST_ITEMS_ADD") && (
              <Button variant="outline" onClick={() => setPickListOpen(true)} disabled={addToShoppingList.isPending}>
                <ShoppingBasket className="mr-1.5 size-4" aria-hidden />
                {t("addToList")}
              </Button>
            )}
          </div>

          <div className="flex items-start gap-4">
            {p.picture_file_name !== null && p.picture_file_name.length > 0 && (
              <img
                src={grocyPictureUrl("productpictures", p.picture_file_name, 400)}
                alt={p.name}
                className="size-20 shrink-0 rounded-xl border object-cover"
                onError={(event) => {
                  event.currentTarget.style.display = "none";
                }}
              />
            )}
            <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-3 rounded-xl border bg-card p-4 sm:grid-cols-3">
              <InfoRow label={t("currentStock")} value={`${formatAmount(product.stock_amount)} ${quName(p.qu_id_stock)}`} />
              <InfoRow label={t("location")} value={locationName(p.location_id)} />
              <InfoRow label={t("group")} value={groupName(p.product_group_id)} />
              <InfoRow label={t("minStock")} value={formatAmount(p.min_stock_amount)} />
              <InfoRow label={t("quStock")} value={quName(p.qu_id_stock)} />
              <InfoRow label={t("quPurchase")} value={quName(p.qu_id_purchase)} />
              {p.calories !== null && <InfoRow label={t("calories")} value={formatAmount(p.calories)} />}
              <InfoRow label={t("avgPrice")} value={product.avg_price !== null ? formatPrice(product.avg_price, currency) : "—"} />
              <InfoRow label={t("lastPrice")} value={product.last_price !== null ? formatPrice(product.last_price, currency) : "—"} />
              {(productUserfields ?? []).map((field) => {
                const raw = productObject?.userfields?.[field.name];
                if (raw === undefined || raw === null) return null;
                const value = field.type === "checkbox" ? (String(raw) === "1" ? tCommon("yes") : tCommon("no")) : String(raw);
                if (value.length === 0) return null;
                return <InfoRow key={field.id} label={field.caption} value={value} />;
              })}
            </dl>
          </div>
        </TabsContent>

        <TabsContent value="entries" className="mt-4">
          <section aria-label={t("stockEntries")}>
            {purchaseRows.length === 0 ? (
              <p className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
                {t("notInStock")}
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50 hover:bg-muted/50">
                      <SortableHead label={t("entryPurchased")} sort={entriesSort} onToggle={toggleEntriesSort} className="pl-4" />
                      <SortableHead label={t("entryPrice")} sort={entriesSort} onToggle={toggleEntriesSort} />
                      <SortableHead label={t("entryAmount")} sort={entriesSort} onToggle={toggleEntriesSort} className="text-right" />
                      <SortableHead label={t("entryDue")} sort={entriesSort} onToggle={toggleEntriesSort} />
                      <SortableHead label={t("entryStore")} sort={entriesSort} onToggle={toggleEntriesSort} className="hidden pr-4 sm:table-cell" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedEntries.map((entry) => (
                      <TableRow key={entry.id}>
                        <TableCell className="pl-4 font-medium tabular-nums">
                          {entry.purchased_date !== null ? formatShortDate(entry.purchased_date) : "—"}
                        </TableCell>
                        <TableCell>
                          <ValueText value={entry.price} currency={currency} />
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums">
                          {formatAmount(entry.amount)}
                          {entry.open && (
                            <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              {tStock("opened")}
                            </span>
                          )}
                        </TableCell>
                        <TableCell>
                          {isNeverDue(entry.best_before_date, entry.due_type ?? 1) ? (
                            <span className="text-xs text-muted-foreground">{tStock("neverExpires")}</span>
                          ) : (
                            <DueBadge status="ok" date={entry.best_before_date} />
                          )}
                        </TableCell>
                        <TableCell className="hidden pr-4 text-muted-foreground sm:table-cell">
                          {storeName(entry.shopping_location_id ?? null)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </TabsContent>

        <TabsContent value="prices" className="mt-4">
          <section aria-label={t("priceHistory")} className="space-y-4">
            {priceCount === 0 ? (
              <p className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
                {t("priceHistoryEmpty")}
              </p>
            ) : (
              <>
                {chartPoints.length >= 2 && (
                  <PriceChart points={chartPoints} currency={currency} locale={locale} />
                )}
                <div className="overflow-hidden rounded-xl border">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50 hover:bg-muted/50">
                        <SortableHead label={t("phDate")} sort={pricesSort} onToggle={togglePricesSort} className="pl-4" />
                        <SortableHead label={t("phPrice")} sort={pricesSort} onToggle={togglePricesSort} className="text-right" />
                        <SortableHead label={t("phStore")} sort={pricesSort} onToggle={togglePricesSort} className="pr-4" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sortedPrices.map((entry) => (
                        <TableRow key={`${entry.date}-${entry.price ?? ""}`}>
                          <TableCell className="pl-4 tabular-nums text-muted-foreground">
                            {formatShortDate(entry.date)}
                          </TableCell>
                          <TableCell className="text-right">
                            <ValueText value={entry.price} currency={currency} />
                          </TableCell>
                          <TableCell className="pr-4">{entry.shopping_location?.name ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </>
            )}
          </section>
        </TabsContent>
      </Tabs>

      {pickListOpen && (
        <AddToListDialog
          productName={p.name}
          onClose={() => setPickListOpen(false)}
          onPick={(listId) => {
            setPickListOpen(false);
            addToList(listId);
          }}
        />
      )}

      {action === "purchase" && <PurchaseDialog product={product} onClose={() => setAction(null)} />}
      {action === "consume" && <ConsumeDialog product={product} onClose={() => setAction(null)} />}
      {action === "inventory" && <InventoryDialog product={product} onClose={() => setAction(null)} />}
      {action === "transfer" && <TransferDialog product={product} onClose={() => setAction(null)} />}
      {action === "open" && <OpenDialog product={product} onClose={() => setAction(null)} />}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm font-medium tabular-nums">{value}</dd>
    </div>
  );
}

/** One sortable header cell for the product-detail tables (iteration #37). */
function SortableHead({
  label,
  sort,
  onToggle,
  className,
}: {
  label: string;
  sort: ColumnSort | null;
  onToggle: (header: string) => void;
  className?: string;
}) {
  return (
    <TableHead aria-sort={ariaSortOf({ header: label, sortValue: true }, sort)} className={className}>
      <SortableHeaderButton
        label={label}
        active={sort?.header === label}
        dir={sort?.header === label ? sort.dir : "asc"}
        onClick={() => onToggle(label)}
      />
    </TableHead>
  );
}
