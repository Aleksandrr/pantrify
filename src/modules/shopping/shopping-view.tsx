"use client";

import { ListPlus, Plus, Search, ShoppingBasket, Trash2 } from "lucide-react";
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
import { useAddMissingProducts, useClearShoppingDone, useRemoveShoppingItem, useSetShoppingItemDone, useShoppingItems, useShoppingLists } from "./use-shopping";
import { useProductGroups, useProducts, useQuantityUnits } from "@/modules/stock/use-stock";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatAmount } from "@/lib/format";
import { EmptyListIllustration } from "@/components/illustrations/illustrations";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AddItemDialog, ShoppingPurchaseDialog } from "./shopping-dialogs";
import type { ShoppingRowIdentity } from "./use-shopping";
import { cn } from "@/lib/utils";

export function ShoppingView() {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");

  const { data: lists, isLoading: listsLoading, isError, error, refetch } = useShoppingLists();
  const { data: items, isLoading: itemsLoading } = useShoppingItems();
  const { data: products } = useProducts();
  const { data: groups } = useProductGroups();
  const { data: quantityUnits } = useQuantityUnits();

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
          <Skeleton key={index} className="h-16 w-full rounded-xl" />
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
    <div className="space-y-4">
      <section aria-label={t("title")} className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <Select
          value={listId === null ? undefined : String(listId)}
          onValueChange={(value) => setSelectedListId(Number(value))}
        >
          <SelectTrigger aria-label={t("listLabel")} className="w-full lg:w-56">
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
          <Button
            variant="outline"
            size="sm"
            aria-label={t("addMissing")}
            onClick={() => listId !== null && addMissing.mutate({ listId })}
            disabled={addMissing.isPending || listId === null}
          >
            <ListPlus className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("addMissing")}</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label={t("clearDone")}
            onClick={() => listId !== null && clearDone.mutate({ listId })}
            disabled={clearDone.isPending || listId === null || totals.done === 0}
          >
            <Trash2 className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("clearDone")}</span>
          </Button>
        </div>
      </section>

      <section aria-label={tCommon("search")} className="flex gap-2">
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
        <Button aria-label={t("addItem")} onClick={() => setAddOpen(true)} disabled={listId === null}>
          <Plus className="size-4" aria-hidden />
          <span className="hidden sm:inline">{t("addItem")}</span>
        </Button>
      </section>

      {showEmptyState ? (
        <div className="space-y-3 rounded-2xl border border-dashed py-10 text-center">
          <EmptyListIllustration className="mx-auto h-36 w-56" />
          <p className="text-sm font-medium">{t("empty")}</p>
          <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
        </div>
      ) : (
        <>
          {views.length > 0 && (
            <p className="text-xs text-muted-foreground" role="status">
              {t("itemsTotal", { count: totals.total })}
              {totals.done > 0 && ` · ${t("itemsDone")}: ${totals.done}`}
            </p>
          )}

          {grouped.map((group) => (
            <section key={group.groupId ?? "none"} aria-label={group.label || t("ungrouped")} className="space-y-2">
              {group.label.length > 0 && (
                <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.label}
                </h3>
              )}
              <ul className="space-y-2">
                {group.items.map((view) => (
                  <ShoppingRow key={view.itemId} view={view} listId={listId ?? 0} onPurchase={setPurchaseItem} />
                ))}
              </ul>
            </section>
          ))}

          {doneViews.length > 0 && (
            <section aria-label={t("itemsDone")} className="space-y-2">
              <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("itemsDone")} · {doneViews.length}
              </h3>
              <ul className="space-y-2">
                {doneViews.map((view) => (
                  <ShoppingRow key={view.itemId} view={view} listId={listId ?? 0} onPurchase={setPurchaseItem} />
                ))}
              </ul>
            </section>
          )}

          {visible.length === 0 && views.length > 0 && (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <p className="text-sm font-medium">{tCommon("empty")}</p>
            </div>
          )}
        </>
      )}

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

  const row: ShoppingRowIdentity = {
    itemId: view.itemId,
    listId,
    productId: view.productId,
    note: view.note,
    productName: view.name,
  };

  return (
    <li
      className={cn(
        "rounded-xl border bg-card transition-opacity",
        view.done && "opacity-70",
      )}
    >
      <div className="flex items-center gap-3 p-3">
        <Checkbox
          checked={view.done}
          disabled={setDone.isPending}
          onCheckedChange={() => setDone.mutate({ row, done: !view.done })}
          aria-label={view.done ? t("markUndone") : t("markDone")}
          className="size-5"
        />
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-medium", view.done && "line-through")}>{view.name}</p>
          {view.productId !== null && view.note !== null && (
            <p className="truncate text-xs text-muted-foreground">{view.note}</p>
          )}
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums">
          {formatAmount(view.amount)}
          {view.qu.length > 0 && <span className="ml-1 text-xs font-normal text-muted-foreground">{view.qu}</span>}
        </p>
        <div className="flex shrink-0 gap-1">
          {view.productId !== null && (
            <Button
              size="icon"
              variant="ghost"
              className="size-9 rounded-lg text-primary"
              aria-label={t("purchaseTitle")}
              title={t("purchaseTitle")}
              onClick={() => onPurchase(view)}
            >
              <ShoppingBasket className="size-4.5" aria-hidden />
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="size-9 rounded-lg text-muted-foreground hover:text-destructive"
            aria-label={t("remove")}
            title={t("remove")}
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
