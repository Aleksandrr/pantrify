"use client";

import { ListPlus, Minus, Plus, Search, ShoppingBasket, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  buildItemViews,
  groupItems,
  itemsOfList,
  searchItems,
  shoppingTotals,
  type ShoppingItemView,
} from "./shopping-logic";
import {
  useAddMissingProducts,
  useClearShoppingDone,
  useRemoveShoppingItem,
  useSetShoppingItemAmount,
  useSetShoppingItemDone,
  useShoppingItems,
  useShoppingLists,
} from "./use-shopping";
import { useCurrency } from "@/modules/stock/use-stock";
import { useProductGroups, useProducts, useQuantityUnits, useStock } from "@/modules/stock/use-stock";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatAmount, formatPrice } from "@/lib/format";
import { EmptyListIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AddItemDialog, ShoppingPurchaseDialog, InlineAddProduct } from "./shopping-dialogs";
import type { ShoppingRowIdentity } from "./use-shopping";
import { cn } from "@/lib/utils";

/** Collapsible product-group section with a live counter (design.md §5). */
function ShoppingGroupSection({
  label,
  items,
  listId,
  defaultOpen = true,
  counterMode = "open",
  onPurchase,
}: {
  label: string;
  items: ShoppingItemView[];
  listId: number;
  defaultOpen?: boolean;
  /** «open» — сколько осталось купить (группы); «all» — всего строк (секция купленного). */
  counterMode?: "open" | "all";
  onPurchase: (view: ShoppingItemView) => void;
}) {
  const t = useTranslations("shopping");
  const [open, setOpen] = useState(defaultOpen);
  const counter = counterMode === "all" ? items.length : items.filter((view) => !view.done).length;
  const ChevronIcon = open ? "chevron-down" : "chevron-right";

  return (
    <section aria-label={label || t("ungrouped")} className="overflow-hidden rounded-xl border bg-card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className={cn(
          "flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground",
          "transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
        )}
      >
        <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          {ChevronIcon === "chevron-down" ? (
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        <span className="min-w-0 flex-1 truncate">{label || t("ungrouped")}</span>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
          {counter}
        </span>
      </button>
      {open && (
        <ul className="divide-y border-t">
          {items.map((view) => (
            <ShoppingRow key={view.itemId} view={view} listId={listId} onPurchase={onPurchase} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ShoppingRow({
  view,
  listId,
  onPurchase,
}: {
  view: ShoppingItemView;
  listId: number;
  onPurchase: (view: ShoppingItemView) => void;
}) {
  const t = useTranslations("shopping");
  const setDone = useSetShoppingItemDone();
  const remove = useRemoveShoppingItem();
  const setAmount = useSetShoppingItemAmount();
  const [amountDraft, setAmountDraft] = useState<number | null>(null);

  const row: ShoppingRowIdentity = {
    itemId: view.itemId,
    listId,
    productId: view.productId,
    note: view.note,
    productName: view.name,
  };

  const commitAmount = (next: number): void => {
    setAmountDraft(null);
    if (next === view.amount) return;
    setAmount.mutate({ row, amount: next });
  };

  const shownAmount = amountDraft ?? view.amount;

  return (
    <li
      className={cn(
        "group/row transition-colors hover:bg-muted/30",
        view.done && "bg-muted/20",
      )}
    >
      <div className="flex items-center gap-3 px-3.5 py-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={view.done}
          aria-label={view.done ? t("markUndone") : t("markDone")}
          disabled={setDone.isPending}
          onClick={() => setDone.mutate({ row, done: !view.done })}
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-full border-2 transition-all",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-90",
            view.done
              ? "border-primary bg-primary text-primary-foreground"
              : "border-muted-foreground/40 hover:border-primary",
          )}
        >
          {view.done && (
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" aria-hidden>
              <path d="M5 13l4 4 10-10" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-sm font-medium transition-all",
              view.done && "text-muted-foreground line-through decoration-muted-foreground/60",
            )}
          >
            {view.name}
          </p>
          {view.productId !== null && view.note !== null && view.note !== view.name && (
            <p className="truncate text-xs text-muted-foreground">{view.note}</p>
          )}
        </div>

        {view.productId !== null ? (
          <div className="flex shrink-0 items-center gap-0.5" aria-label={t("itemsTotal", { count: 1 })}>
            <Button
              size="icon"
              variant="ghost"
              className="size-7 rounded-md text-muted-foreground hover:text-foreground"
              aria-label={t("decreaseAmount")}
              disabled={setAmount.isPending}
              onClick={() => commitAmount(Math.max(0, view.amount - 1))}
            >
              <Minus className="size-3.5" aria-hidden />
            </Button>
            <input
              className="w-11 rounded-md border-none bg-transparent text-center text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              inputMode="decimal"
              aria-label={t("itemsTotal", { count: 1 })}
              value={formatAmount(shownAmount)}
              onChange={(event) => {
                const parsed = Number(event.target.value.replace(",", "."));
                setAmountDraft(Number.isFinite(parsed) ? parsed : null);
              }}
              onFocus={(event) => event.target.select()}
              onBlur={() => {
                if (amountDraft === null) return;
                commitAmount(Math.max(0, amountDraft));
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                if (amountDraft === null) return;
                commitAmount(Math.max(0, amountDraft));
              }}
            />
            <Button
              size="icon"
              variant="ghost"
              className="size-7 rounded-md text-muted-foreground hover:text-foreground"
              aria-label={t("increaseAmount")}
              disabled={setAmount.isPending}
              onClick={() => commitAmount(view.amount + 1)}
            >
              <Plus className="size-3.5" aria-hidden />
            </Button>
            {view.qu.length > 0 && (
              <span className="w-8 shrink-0 truncate text-right text-xs text-muted-foreground">{view.qu}</span>
            )}
          </div>
        ) : (
          <p className="shrink-0 text-sm font-semibold tabular-nums">{formatAmount(view.amount)}</p>
        )}

        <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover/row:opacity-100 md:focus-within:opacity-100">
          {view.productId !== null && (
            <Button
              size="icon"
              variant="ghost"
              className="size-8 rounded-lg text-primary"
              aria-label={t("purchaseTitle")}
              onClick={() => onPurchase(view)}
            >
              <ShoppingBasket className="size-4.5" aria-hidden />
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="size-8 rounded-lg text-muted-foreground hover:text-destructive"
            aria-label={t("remove")}
            disabled={remove.isPending}
            onClick={() => remove.mutate({ row })}
          >
            <Trash2 className="size-4.5" aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

export function ShoppingView() {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const currency = useCurrency();

  const { data: lists, isLoading: listsLoading, isError, error, refetch } = useShoppingLists();
  const { data: items, isLoading: itemsLoading } = useShoppingItems();
  const { data: products } = useProducts();
  const { data: groups } = useProductGroups();
  const { data: quantityUnits } = useQuantityUnits();
  const { data: stock } = useStock();

  const [selectedListId, setSelectedListId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [purchaseItem, setPurchaseItem] = useState<ShoppingItemView | null>(null);

  const clearDone = useClearShoppingDone();
  const addMissing = useAddMissingProducts();

  const listId = useMemo(
    () => selectedListId ?? lists?.find((list) => list.id === selectedListId)?.id ?? lists?.[0]?.id ?? null,
    [selectedListId, lists],
  );

  const views = useMemo(() => {
    if (listId === null) return [];
    return buildItemViews(itemsOfList(items ?? [], listId), products ?? [], quantityUnits ?? []);
  }, [items, listId, products, quantityUnits]);

  const visible = useMemo(() => searchItems(views, search), [views, search]);
  const openViews = useMemo(() => visible.filter((view) => !view.done), [visible]);
  const doneViews = useMemo(() => visible.filter((view) => view.done), [visible]);
  const grouped = useMemo(() => groupItems(openViews, groups ?? []), [openViews, groups]);
  const totals = shoppingTotals(views);

  /** Rough total from current stock value per unit — a planning aid, not an
   *  invoice (design.md §5). Uses /stock "value" so no extra requests fire. */
  const estimated = useMemo(() => {
    if (stock === undefined) return null;
    const priceById = new Map<number, number>();
    for (const entry of stock) {
      if (entry.value !== null && entry.amount > 0) {
        priceById.set(entry.product_id, entry.value / entry.amount);
      }
    }
    let sum = 0;
    let known = 0;
    for (const view of openViews) {
      if (view.productId === null) continue;
      const price = priceById.get(view.productId);
      if (price === undefined) continue;
      sum += price * view.amount;
      known += 1;
    }
    return known > 0 ? sum : null;
  }, [stock, openViews]);

  const progress = totals.total > 0 ? Math.round((totals.done / totals.total) * 100) : 0;

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-8">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (listsLoading || itemsLoading) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label={tCommon("loading")}>
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-14 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (lists !== undefined && lists.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed py-16 text-center">
        <p className="text-sm font-medium">{t("noLists")}</p>
      </div>
    );
  }

  const showEmptyState = items !== undefined && views.length === 0 && search.trim().length === 0;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <section aria-label={t("listLabel")} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select
            value={listId === null ? undefined : String(listId)}
            onValueChange={(value) => setSelectedListId(Number(value))}
          >
            <SelectTrigger aria-label={t("listLabel")} className="w-full sm:w-56">
              <SelectValue placeholder={t("listLabel")} />
            </SelectTrigger>
            <SelectContent>
              {(lists ?? []).map((list) => (
                <SelectItem key={list.id} value={String(list.id)}>
                  {list.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex flex-1 items-center justify-end gap-2">
            <Button variant="outline" size="sm" onClick={() => setAddOpen(true)} disabled={listId === null}>
              {t("addDetailed")}
            </Button>
          </div>
        </section>

        {listId !== null && (
          <InlineAddProduct listId={listId} products={(products ?? []).filter((p) => p.active)} />
        )}

        {views.length > 0 && (
          <div className="space-y-2" role="status">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>{t("progress", { done: totals.done, total: totals.total })}</span>
              <span className="tabular-nums">{progress}%</span>
            </div>
            <div
              className="h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
            >
              <div
                className="h-full rounded-full bg-primary transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {showEmptyState ? (
          <div className="space-y-3 rounded-2xl border border-dashed py-12 text-center">
            <EmptyListIllustration className="mx-auto h-36 w-56" />
            <p className="text-sm font-medium">{t("empty")}</p>
          </div>
        ) : (
          <>
            {search.trim().length > 0 && (
              <section aria-label={tCommon("search")} className="relative">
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
              </section>
            )}

            <div className="space-y-3">
              {grouped.map((group) => (
                <ShoppingGroupSection
                  key={group.groupId ?? "none"}
                  label={group.label}
                  items={group.items}
                  listId={listId ?? 0}
                  onPurchase={setPurchaseItem}
                />
              ))}
            </div>

            {doneViews.length > 0 && (
              <ShoppingGroupSection
                label={t("itemsDone")}
                items={doneViews}
                listId={listId ?? 0}
                defaultOpen={false}
                counterMode="all"
                onPurchase={setPurchaseItem}
              />
            )}

            {visible.length === 0 && views.length > 0 && (
              <div className="rounded-xl border border-dashed py-12 text-center">
                <p className="text-sm font-medium">{tCommon("empty")}</p>
              </div>
            )}
          </>
        )}
      </div>

      <aside className="hidden space-y-4 xl:block" aria-label={t("summaryTitle")}>
        <div className="sticky top-20 space-y-4">
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">{t("summaryTitle")}</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">{t("itemsTotal", { count: totals.total - totals.done })}</dt>
                <dd className="text-lg font-semibold tabular-nums">{totals.total - totals.done}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-muted-foreground">{t("itemsDone")}</dt>
                <dd className="text-lg font-semibold tabular-nums">{totals.done}</dd>
              </div>
              {estimated !== null && (
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-muted-foreground">{t("estimated", { total: "" }).trim()}</dt>
                  <dd className="text-lg font-semibold tabular-nums">
                    {formatPrice(estimated, currency)}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          <section className="space-y-2 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">{t("actionsTitle")}</h2>
            <div className="flex flex-col gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => listId !== null && addMissing.mutate({ listId })}
                disabled={addMissing.isPending || listId === null}
              >
                <ListPlus className="size-4" aria-hidden />
                {t("addMissing")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => listId !== null && clearDone.mutate({ listId })}
                disabled={clearDone.isPending || listId === null || totals.done === 0}
              >
                <Trash2 className="size-4" aria-hidden />
                {t("clearDone")}
              </Button>
            </div>
          </section>
        </div>
      </aside>

      <div className="flex gap-2 xl:hidden">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          aria-label={t("addMissing")}
          onClick={() => listId !== null && addMissing.mutate({ listId })}
          disabled={addMissing.isPending || listId === null}
        >
          <ListPlus className="size-4" aria-hidden />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          aria-label={t("clearDone")}
          onClick={() => listId !== null && clearDone.mutate({ listId })}
          disabled={clearDone.isPending || listId === null || totals.done === 0}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      {addOpen && listId !== null && (
        <AddItemDialog listId={listId} products={products ?? []} onClose={() => setAddOpen(false)} />
      )}
      {purchaseItem !== null && listId !== null && (
        <ShoppingPurchaseDialog
          item={purchaseItem}
          listId={listId}
          product={products?.find((p) => p.id === purchaseItem.productId) ?? null}
          onClose={() => setPurchaseItem(null)}
        />
      )}
    </div>
  );
}
