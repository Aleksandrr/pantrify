"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import type { StockItemView } from "./stock-overview";
import { useAddStock, useConsumeStock } from "./use-stock";
import { usePermissions } from "@/modules/user/use-permissions";
import { formatAmount, formatPrice } from "@/lib/format";
import { RowCheckbox } from "@/components/list/list-selection";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";
import { DueBadge, ValueText } from "./stock-ui";

interface RowFormat {
  locale: string;
  decimals: { amounts: number; prices: number };
}

interface SelectionProps {
  selected: boolean;
  onToggle: () => void;
}

export function useQuickActions(productId: number, name: string) {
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

interface SelectionProps {
  selected: boolean;
  onToggle: () => void;
}

export function StockRow({
  item,
  onOpen,
  locale,
  decimals,
  selected,
  onToggle,
}: { item: StockItemView; onOpen: (id: number) => void } & RowFormat & SelectionProps) {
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
      <TableCell className="pl-4">
        <RowCheckbox checked={selected} onToggle={onToggle} label={item.name} />
      </TableCell>
      <TableCell className="max-w-64 font-medium">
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

export function StockCard({
  item,
  onOpen,
  locale,
  decimals,
  selected,
  onToggle,
}: { item: StockItemView; onOpen: (id: number) => void } & RowFormat & SelectionProps) {
  const t = useTranslations("stock");
  const { can } = usePermissions();
  const { consumeOne, isConsuming, addOne, isAdding } = useQuickActions(item.productId, item.name);
  const canConsume = can("STOCK_CONSUME");
  const canPurchase = can("STOCK_PURCHASE");

  return (
    <li className="rounded-xl border bg-card">
      <div className="flex items-stretch">
        <div className="flex items-center border-r pl-3">
          <RowCheckbox checked={selected} onToggle={onToggle} label={item.name} />
        </div>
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
export function StockCompactRow({
  item,
  onOpen,
  locale,
  decimals,
  selected,
  onToggle,
}: { item: StockItemView; onOpen: (id: number) => void } & RowFormat & SelectionProps) {
  const t = useTranslations("stock");
  const { can } = usePermissions();
  const { consumeOne, isConsuming, addOne, isAdding } = useQuickActions(item.productId, item.name);
  const canConsume = can("STOCK_CONSUME");
  const canPurchase = can("STOCK_PURCHASE");

  return (
    <li className="group flex items-center gap-3 px-3 py-1.5 transition-colors hover:bg-muted/30">
      <RowCheckbox checked={selected} onToggle={onToggle} label={item.name} className="shrink-0" />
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
            className="size-9 rounded-md text-muted-foreground hover:text-foreground"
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
            className="size-9 rounded-md text-muted-foreground hover:text-foreground"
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
