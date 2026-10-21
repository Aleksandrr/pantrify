"use client";

import { Check, ListPlus, Minus, Pencil, Plus, Search, ShoppingBasket, Trash2 } from "lucide-react";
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
import { useCurrency, useProductGroups, useProducts, useQuantityUnits, useStock } from "@/modules/stock/use-stock";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatAmount, formatPrice } from "@/lib/format";
import { EmptyListIllustration } from "@/components/illustrations/illustrations";
import type { ShoppingList } from "@/lib/grocy/schemas/shopping";
import { usePermissions } from "@/modules/user/use-permissions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  CheckoutDialog,
  DeletePurchaseDialog,
  InlineAddProduct,
  PurchaseNameDialog,
  ShoppingPurchaseDialog,
} from "./shopping-dialogs";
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
  const { can } = usePermissions();
  const canEditItems = can("SHOPPINGLIST_ITEMS_ADD");
  const canRemoveItems = can("SHOPPINGLIST_ITEMS_DELETE");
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
      {/* Mobile-first row (iteration #16): the name keeps its own full-width
       *  line and wraps up to two lines — the amount stepper and actions wrap
       *  onto a second right-aligned line instead of squeezing the name into
       *  ~100px with a hard truncate. On roomy screens it collapses back to
       *  one line (grow fills the free space, ml-auto becomes a no-op). */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={view.done}
          aria-label={view.done ? t("markUndone") : t("markDone")}
          disabled={setDone.isPending || !canEditItems}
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

        <div className="min-w-0 grow basis-40">
          <p
            className={cn(
              "break-words text-sm font-medium leading-snug line-clamp-2 transition-all",
              view.done && "text-muted-foreground line-through decoration-muted-foreground/60",
            )}
          >
            {view.name}
          </p>
          {view.productId !== null && view.note !== null && view.note !== view.name && (
            <p className="break-words text-xs text-muted-foreground line-clamp-2">{view.note}</p>
          )}
        </div>

        {view.productId !== null ? (
          <div className="ml-auto flex shrink-0 items-center gap-0.5" aria-label={t("itemsTotal", { count: 1 })}>
            <Button
              size="icon"
              variant="ghost"
              className="size-9 rounded-md text-muted-foreground hover:text-foreground"
              aria-label={t("decreaseAmount")}
              disabled={setAmount.isPending || !canEditItems}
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
              className="size-9 rounded-md text-muted-foreground hover:text-foreground"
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
          <p className="ml-auto shrink-0 text-sm font-semibold tabular-nums">{formatAmount(view.amount)}</p>
        )}

        <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover/row:opacity-100 md:focus-within:opacity-100">
          {view.productId !== null && (
            <Button
              size="icon"
              variant="ghost"
              className="size-11 rounded-lg text-primary"
              aria-label={t("purchaseTitle")}
              onClick={() => onPurchase(view)}
            >
              <ShoppingBasket className="size-4.5" aria-hidden />
            </Button>
          )}
          {canRemoveItems && (
            <Button
              size="icon"
              variant="ghost"
              className="size-11 rounded-lg text-muted-foreground hover:text-destructive"
              aria-label={t("remove")}
              disabled={remove.isPending}
              onClick={() => remove.mutate({ row })}
            >
              <Trash2 className="size-4.5" aria-hidden />
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/** Purchase chips: one chip per shopping list («покупка = поход в магазин»). */
function PurchaseChips({
  lists,
  activeId,
  openCounts,
  onSelect,
  onNew,
}: {
  lists: ShoppingList[];
  activeId: number | null;
  openCounts: Map<number, number>;
  onSelect: (listId: number) => void;
  onNew: () => void;
}) {
  const t = useTranslations("shopping");
  return (
    <div className="flex min-w-0 grow items-center gap-2">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label={t("listLabel")}>
        {lists.map((list) => {
          const active = list.id === activeId;
          const count = openCounts.get(list.id) ?? 0;
          return (
            <button
              key={list.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(list.id)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-card text-foreground hover:bg-accent",
              )}
            >
              <span className="max-w-44 truncate">{list.name}</span>
              {count > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums",
                    active ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <Button variant="outline" size="sm" className="shrink-0" onClick={onNew}>
        <Plus className="size-4" aria-hidden />
        <span className="hidden sm:inline">{t("newPurchase")}</span>
      </Button>
    </div>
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
  const [purchaseItem, setPurchaseItem] = useState<ShoppingItemView | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [nameDialog, setNameDialog] = useState<ShoppingList | null | undefined>(undefined);
  const [deleteList, setDeleteList] = useState<ShoppingList | null>(null);

  const clearDone = useClearShoppingDone();
  const addMissing = useAddMissingProducts();
  const { can } = usePermissions();
  const canAddItems = can("SHOPPINGLIST_ITEMS_ADD");
  const canDeleteItems = can("SHOPPINGLIST_ITEMS_DELETE");

  const listId = useMemo(
    () => selectedListId ?? lists?.find((list) => list.id === selectedListId)?.id ?? lists?.[0]?.id ?? null,
    [selectedListId, lists],
  );

  const activeList = useMemo(
    () => (lists ?? []).find((list) => list.id === listId) ?? null,
    [lists, listId],
  );

  /** Open (not yet bought) item count per purchase — the chip badge. */
  const openCounts = useMemo(() => {
    const map = new Map<number, number>();
    for (const item of items ?? []) {
      if (item.done === true) continue;
      map.set(item.shopping_list_id, (map.get(item.shopping_list_id) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const views = useMemo(() => {
    if (listId === null) return [];
    return buildItemViews(itemsOfList(items ?? [], listId), products ?? [], quantityUnits ?? []);
  }, [items, listId, products, quantityUnits]);

  const visible = useMemo(() => searchItems(views, search), [views, search]);
  const openViews = useMemo(() => visible.filter((view) => !view.done), [visible]);
  const doneViews = useMemo(() => visible.filter((view) => view.done), [visible]);
  const grouped = useMemo(() => groupItems(openViews, groups ?? []), [openViews, groups]);
  const totals = shoppingTotals(views);

  /** Purchasable done items (products only — notes cannot enter stock). */
  const checkoutItems = useMemo(
    () => views.filter((view) => view.done && view.productId !== null),
    [views],
  );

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
        <EmptyListIllustration className="mx-auto h-36 w-56" />
        <p className="mt-3 text-sm font-medium">{t("noLists")}</p>
        <Button size="sm" className="mt-4" onClick={() => setNameDialog(null)}>
          <Plus className="size-4" aria-hidden />
          {t("newPurchase")}
        </Button>
      </div>
    );
  }

  const showEmptyState = items !== undefined && views.length === 0 && search.trim().length === 0;

  const management = activeList !== null && (
    <div className="flex shrink-0 gap-1">
      <Button
        size="icon"
        variant="ghost"
        className="size-11 rounded-lg text-muted-foreground hover:text-foreground"
        aria-label={t("renamePurchase")}
        onClick={() => setNameDialog(activeList)}
      >
        <Pencil className="size-4" aria-hidden />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-11 rounded-lg text-muted-foreground hover:text-destructive"
        aria-label={t("deletePurchase")}
        onClick={() => setDeleteList(activeList)}
      >
        <Trash2 className="size-4" aria-hidden />
      </Button>
    </div>
  );

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <section aria-label={t("listLabel")} className="flex items-center gap-2">
          <PurchaseChips
            lists={lists ?? []}
            activeId={listId}
            openCounts={openCounts}
            onSelect={setSelectedListId}
            onNew={() => setNameDialog(null)}
          />
          {management}
        </section>

        {listId !== null && (
          <div className="flex flex-col gap-2 sm:flex-row">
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
          </div>
        )}

        {listId !== null && canAddItems && (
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
                size="sm"
                onClick={() => setCheckoutOpen(true)}
                disabled={checkoutItems.length === 0}
              >
                <Check className="size-4" aria-hidden />
                {t("checkout")}
              </Button>
              {canAddItems && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => listId !== null && addMissing.mutate({ listId })}
                  disabled={addMissing.isPending || listId === null}
                >
                  <ListPlus className="size-4" aria-hidden />
                  {t("addMissing")}
                </Button>
              )}
              {canDeleteItems && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => listId !== null && clearDone.mutate({ listId })}
                  disabled={clearDone.isPending || listId === null || totals.done === 0}
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t("clearDone")}
                </Button>
              )}
            </div>
          </section>
        </div>
      </aside>

      <div className="flex flex-wrap gap-2 xl:hidden">
        <Button
          size="sm"
          className="flex-1"
          onClick={() => setCheckoutOpen(true)}
          disabled={checkoutItems.length === 0}
        >
          <Check className="size-4" aria-hidden />
          {t("checkout")}
        </Button>
        {canAddItems && (
          <Button
            variant="outline"
            size="sm"
            aria-label={t("addMissing")}
            onClick={() => listId !== null && addMissing.mutate({ listId })}
            disabled={addMissing.isPending || listId === null}
          >
            <ListPlus className="size-4" aria-hidden />
          </Button>
        )}
        <Button
          variant="outline"
          size="sm"
          aria-label={t("clearDone")}
          onClick={() => listId !== null && clearDone.mutate({ listId })}
          disabled={clearDone.isPending || listId === null || totals.done === 0}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      </div>

      {purchaseItem !== null && listId !== null && (
        <ShoppingPurchaseDialog
          item={purchaseItem}
          listId={listId}
          product={products?.find((p) => p.id === purchaseItem.productId) ?? null}
          onClose={() => setPurchaseItem(null)}
        />
      )}
      {checkoutOpen && listId !== null && (
        <CheckoutDialog
          listId={listId}
          items={checkoutItems}
          products={products ?? []}
          onClose={() => setCheckoutOpen(false)}
        />
      )}
      {nameDialog !== undefined && (
        <PurchaseNameDialog list={nameDialog} onClose={() => setNameDialog(undefined)} />
      )}
      {deleteList !== null && (
        <DeletePurchaseDialog list={deleteList} onClose={() => setDeleteList(null)} />
      )}
    </div>
  );
}
