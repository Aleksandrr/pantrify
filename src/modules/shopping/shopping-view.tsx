"use client";

import { Check, ListPlus, Pencil, Plus, Search, Trash2 } from "lucide-react";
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
  useShoppingItems,
  useShoppingLists,
} from "./use-shopping";
import { useCurrency, useProductGroups, useProducts, useQuantityUnits, useStock } from "@/modules/stock/use-stock";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatPrice } from "@/lib/format";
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
import { PurchaseChips, ShoppingGroupSection } from "./shopping-rows";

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
