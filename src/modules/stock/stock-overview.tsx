"use client";

import { AlertTriangle, Clock3, Minus, Package, Plus, Search, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  useAddStock,
  useConsumeStock,
  useCurrency,
  useLocations,
  useProductGroups,
  useQuantityUnits,
  useStock,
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
import { formatAmount, formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { volatileCounts } from "@/lib/grocy";
import { settingNumber, useDecimalPlaces, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import {
  ListDisplayMenu,
  ListPagination,
  useListPrefs,
  usePagedItems,
} from "@/components/list/list-prefs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { DueBadge, StatCard, ValueText } from "./stock-ui";
import { EmptyPantryIllustration } from "@/components/illustrations/illustrations";

interface StockOverviewProps {
  onOpenProduct: (productId: number) => void;
}

interface StockItemView {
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

export function StockOverview({ onOpenProduct }: StockOverviewProps) {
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

  const [search, setSearch] = useState("");
  const [locationId, setLocationId] = useState<string>("all");
  const [groupId, setGroupId] = useState<string>("all");
  const [status, setStatus] = useState<StockFilterStatus>("all");
  const [sort, setSort] = useState<StockSort>("product");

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

  const paged = usePagedItems(items, prefs.pageSize, `${search}|${locationId}|${groupId}|${status}|${sort}`);

  const totalValue = useMemo(
    () => (stock ?? []).reduce((sum, item) => sum + (item.value ?? 0), 0),
    [stock],
  );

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
      <section aria-label={t("summaryValue")} className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label={t("summaryValue")} value={formatPrice(totalValue, currency, locale, decimals.prices)} icon={Wallet} />
        <StatCard
          label={t("summaryProducts", { count: stock?.length ?? 0 })}
          value={String(stock?.length ?? 0)}
          icon={Package}
        />
        <StatCard
          label={t("summaryDue")}
          value={String(volatile ? volatileCounts(volatile).due : 0)}
          icon={Clock3}
          tone={(volatile ? volatileCounts(volatile).due : 0) > 0 ? "warning" : "default"}
        />
        <StatCard
          label={t("summaryOverdue")}
          value={String(volatile ? volatileCounts(volatile).overdue : 0)}
          icon={AlertTriangle}
          tone={(volatile ? volatileCounts(volatile).overdue : 0) > 0 ? "destructive" : "default"}
        />
      </section>

      <section aria-label={tCommon("search")} className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
            aria-label={t("searchPlaceholder")}
            type="search"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center">
          <FilterSelect
            ariaLabel={t("filterLocation")}
            value={locationId}
            onChange={setLocationId}
            allLabel={tCommon("all")}
            options={(locations ?? []).map((loc) => ({ value: String(loc.id), label: loc.name }))}
          />
          <FilterSelect
            ariaLabel={t("filterGroup")}
            value={groupId}
            onChange={setGroupId}
            allLabel={tCommon("all")}
            options={(groups ?? []).map((group) => ({ value: String(group.id), label: group.name }))}
          />
          <Select value={status} onValueChange={(value) => setStatus(value as StockFilterStatus)}>
            <SelectTrigger aria-label={t("filterStatus")} className="w-full lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("statusAll")}</SelectItem>
              <SelectItem value="ok">{t("statusOk")}</SelectItem>
              <SelectItem value="due_soon">{t("statusDueSoon")}</SelectItem>
              <SelectItem value="overdue">{t("statusOverdue")}</SelectItem>
              <SelectItem value="below_min">{t("statusBelowMin")}</SelectItem>
              <SelectItem value="opened">{t("statusOpened")}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(value) => setSort(value as StockSort)}>
            <SelectTrigger aria-label={t("sort")} className="w-full lg:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="product">{t("sortByProduct")}</SelectItem>
              <SelectItem value="due">{t("sortByDue")}</SelectItem>
              <SelectItem value="amount">{t("sortByAmount")}</SelectItem>
            </SelectContent>
          </Select>
          <div className="col-span-2 flex justify-end lg:col-span-1">
            <ListDisplayMenu
              mode={prefs.mode}
              pageSize={prefs.pageSize}
              onModeChange={prefs.setMode}
              onPageSizeChange={prefs.setPageSize}
            />
          </div>
        </div>
      </section>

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
                    <TableHead className="pl-4">{t("colProduct")}</TableHead>
                    <TableHead className="text-right">{t("colAmount")}</TableHead>
                    <TableHead>{t("colDue")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("colLocation")}</TableHead>
                    <TableHead className="hidden text-right lg:table-cell">{t("colValue")}</TableHead>
                    <TableHead className="w-24" aria-label={tCommon("done")} />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paged.pageItems.map((item) => (
                    <StockRow key={item.productId} item={item} onOpen={onOpenProduct} locale={locale} decimals={decimals} />
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {prefs.mode === "cards" && (
            <ul className="space-y-2" aria-label={t("title")}>
              {paged.pageItems.map((item) => (
                <StockCard key={item.productId} item={item} onOpen={onOpenProduct} locale={locale} decimals={decimals} />
              ))}
            </ul>
          )}

          {prefs.mode === "compact" && (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card" aria-label={t("title")}>
              {paged.pageItems.map((item) => (
                <StockCompactRow key={item.productId} item={item} onOpen={onOpenProduct} locale={locale} decimals={decimals} />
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
          />
          <p className="sr-only" aria-live="polite">
            {tList("range", { from: paged.from, to: paged.to, total: paged.total })}
          </p>
        </div>
      )}
    </div>
  );
}

function useQuickActions(productId: number, name: string) {
  const consume = useConsumeStock();
  const add = useAddStock();
  return {
    consumeOne: () => consume.mutate({ productId, input: { amount: 1 }, productName: name }),
    isConsuming: consume.isPending,
    addOne: () => add.mutate({ productId, input: { amount: 1 }, productName: name }),
    isAdding: add.isPending,
  };
}

interface RowFormat {
  locale: string;
  decimals: { amounts: number; prices: number };
}

function StockRow({ item, onOpen, locale, decimals }: { item: StockItemView; onOpen: (id: number) => void } & RowFormat) {
  const t = useTranslations("stock");
  const { can } = usePermissions();
  const { consumeOne, isConsuming, addOne, isAdding } = useQuickActions(item.productId, item.name);
  const canConsume = can("STOCK_CONSUME");
  const canPurchase = can("STOCK_PURCHASE");

  return (
    <TableRow
      className="group cursor-pointer transition-colors hover:bg-muted/40"
      onClick={() => onOpen(item.productId)}
    >
      <TableCell className="max-w-64 pl-4 font-medium">
        <span className="block truncate">{item.name}</span>
        {item.belowMin ? (
          <span className="inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
            {t("belowMin")}
          </span>
        ) : item.amountOpened > 0 ? (
          <span className="text-xs text-muted-foreground">
            {t("opened")}: {formatAmount(item.amountOpened, locale, decimals.amounts)}
          </span>
        ) : null}
      </TableCell>
      <TableCell className="text-right font-semibold tabular-nums">
        {formatAmount(item.amount, locale, decimals.amounts)}{" "}
        <span className="text-xs font-normal text-muted-foreground">{item.qu}</span>
      </TableCell>
      <TableCell>
        <DueBadge status={item.dueStatus} date={item.dueDate} />
      </TableCell>
      <TableCell className="hidden text-muted-foreground md:table-cell">{item.location}</TableCell>
      <TableCell className="hidden text-right lg:table-cell">
        <ValueText value={item.value} currency={item.currency} locale={locale} decimals={decimals.prices} />
      </TableCell>
      <TableCell className="pr-3">
        <div className="flex justify-end gap-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {canConsume && (
            <Button
              size="icon"
              variant="outline"
              className="size-8"
              aria-label={t("quickConsume")}
              disabled={isConsuming || item.amount <= 0}
              onClick={(event) => {
                event.stopPropagation();
                consumeOne();
              }}
            >
              <Minus className="size-4" aria-hidden />
            </Button>
          )}
          {canPurchase && (
            <Button
              size="icon"
              variant="outline"
              className="size-8"
              aria-label={t("quickPurchase")}
              disabled={isAdding}
              onClick={(event) => {
                event.stopPropagation();
                addOne();
              }}
            >
              <Plus className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}

function StockCard({ item, onOpen, locale, decimals }: { item: StockItemView; onOpen: (id: number) => void } & RowFormat) {
  const t = useTranslations("stock");
  const { can } = usePermissions();
  const { consumeOne, isConsuming, addOne, isAdding } = useQuickActions(item.productId, item.name);
  const canConsume = can("STOCK_CONSUME");
  const canPurchase = can("STOCK_PURCHASE");

  return (
    <li className="rounded-xl border bg-card">
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => onOpen(item.productId)}
          className="min-w-0 flex-1 p-3 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          aria-label={item.name}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="min-w-0 truncate font-medium">{item.name}</span>
            <span className="shrink-0 text-lg font-bold tabular-nums">
              {formatAmount(item.amount, locale, decimals.amounts)}
              {item.qu.length > 0 && (
                <span className="ml-1 text-xs font-normal text-muted-foreground">{item.qu}</span>
              )}
            </span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <DueBadge status={item.dueStatus} date={item.dueDate} />
            {item.value !== null && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatPrice(item.value, item.currency, locale, decimals.prices)}
              </span>
            )}
          </div>
          {item.belowMin && (
            <span className="mt-1 inline-flex rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
              {t("belowMin")}
            </span>
          )}
        </button>
        {(canConsume || canPurchase) && (
          <div className="flex flex-col justify-center gap-1 border-l p-2">
            {canConsume && (
              <Button
                size="icon"
                variant="ghost"
                className="size-10 rounded-lg"
                aria-label={t("quickConsume")}
                disabled={isConsuming || item.amount <= 0}
                onClick={consumeOne}
              >
                <Minus className="size-5" aria-hidden />
              </Button>
            )}
            {canPurchase && (
              <Button
                size="icon"
                variant="ghost"
                className="size-10 rounded-lg text-primary"
                aria-label={t("quickPurchase")}
                disabled={isAdding}
                onClick={addOne}
              >
                <Plus className="size-5" aria-hidden />
              </Button>
            )}
          </div>
        )}
      </div>
    </li>
  );
}

/** Compact mode: one dense line per product. */
function StockCompactRow({ item, onOpen, locale, decimals }: { item: StockItemView; onOpen: (id: number) => void } & RowFormat) {
  const t = useTranslations("stock");
  const { can } = usePermissions();
  const { consumeOne, isConsuming, addOne, isAdding } = useQuickActions(item.productId, item.name);
  const canConsume = can("STOCK_CONSUME");
  const canPurchase = can("STOCK_PURCHASE");

  return (
    <li className="group flex items-center gap-3 px-3 py-1.5 transition-colors hover:bg-muted/30">
      <button
        type="button"
        onClick={() => onOpen(item.productId)}
        className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        aria-label={item.name}
      >
        {item.name}
        {item.belowMin && (
          <span className="ml-2 rounded-full bg-destructive/10 px-1.5 py-0.5 text-[11px] font-medium text-destructive">
            {t("belowMin")}
          </span>
        )}
      </button>
      <DueBadge status={item.dueStatus} date={item.dueDate} />
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {formatAmount(item.amount, locale, decimals.amounts)}
        {item.qu.length > 0 && <span className="ml-1 text-[11px] font-normal text-muted-foreground">{item.qu}</span>}
      </span>
      <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
        {canConsume && (
          <Button
            size="icon"
            variant="ghost"
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            aria-label={t("quickConsume")}
            disabled={isConsuming || item.amount <= 0}
            onClick={consumeOne}
          >
            <Minus className="size-3.5" aria-hidden />
          </Button>
        )}
        {canPurchase && (
          <Button
            size="icon"
            variant="ghost"
            className="size-7 rounded-md text-muted-foreground hover:text-foreground"
            aria-label={t("quickPurchase")}
            disabled={isAdding}
            onClick={addOne}
          >
            <Plus className="size-3.5" aria-hidden />
          </Button>
        )}
      </div>
    </li>
  );
}

function FilterSelect({
  ariaLabel,
  value,
  onChange,
  allLabel,
  options,
}: {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  allLabel: string;
  options: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={ariaLabel} className="w-full lg:w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value="all">{allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
