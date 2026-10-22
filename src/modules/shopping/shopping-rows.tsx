"use client";

/**
 * Строки и группы списка покупок (разрез shopping-view.tsx, итерация #27).
 * ShoppingGroupSection — сворачиваемая секция группы товаров;
 * ShoppingRow — строка с чекбоксом/степпером/действиями;
 * PurchaseChips — переключатель «покупок» (списков) с бейджами.
 */

import { Minus, Plus, ShoppingBasket, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ShoppingItemView } from "./shopping-logic";
import {
  useRemoveShoppingItem,
  useSetShoppingItemAmount,
  useSetShoppingItemDone,
  type ShoppingRowIdentity,
} from "./use-shopping";
import { usePermissions } from "@/modules/user/use-permissions";
import { formatAmount } from "@/lib/format";
import type { ShoppingList } from "@/lib/grocy/schemas/shopping";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Collapsible product-group section with a live counter (design.md §5). */
export function ShoppingGroupSection({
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
export function PurchaseChips({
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
