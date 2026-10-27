"use client";

import { AlertTriangle, CircleOff, Clock3 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { type DueStatus, daysUntil } from "@/lib/stock-logic";
import type { StockItemView } from "./stock-overview";
import { formatPrice, formatRelativeDays, formatShortDate } from "@/lib/format";


/** Due date badge: never color-only — icon + text (WCAG 2.2 AA). */
export function DueBadge({ status, date }: { status: DueStatus; date: string | null }) {
  const t = useTranslations("stock");
  const locale = useLocale();

  if (status === "never") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <CircleOff className="size-3.5" aria-hidden />
        {t("neverExpires")}
      </span>
    );
  }
  if (date === null) return null;

  const days = daysUntil(date, new Date());
  const relative = formatRelativeDays(days, locale);

  if (status === "overdue") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        <AlertTriangle className="size-3.5" aria-hidden />
        {t("statusOverdue")}: {relative}
      </span>
    );
  }
  if (status === "due_soon") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
        <Clock3 className="size-3.5" aria-hidden />
        {formatShortDate(date, locale)} · {relative}
      </span>
    );
  }
  return <span className="text-xs text-muted-foreground">{formatShortDate(date, locale)}</span>;
}

/** Stat card: dominant value + muted label + tinted icon (design.md §5). */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string;
  icon: typeof AlertTriangle;
  tone?: "default" | "warning" | "destructive";
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4">
      <span
        className={cn(
          "flex size-10 shrink-0 items-center justify-center rounded-full",
          tone === "default" && "bg-primary/10 text-primary",
          tone === "warning" && "bg-warning/15 text-warning",
          tone === "destructive" && "bg-destructive/10 text-destructive",
        )}
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p
          className={cn(
            "truncate text-2xl font-semibold leading-tight tabular-nums",
            tone === "warning" && "text-warning",
            tone === "destructive" && "text-destructive",
          )}
        >
          {value}
        </p>
        <p className="truncate text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function ValueText({
  value,
  currency,
  locale,
  decimals = 2,
}: {
  value: number | null;
  currency: string;
  locale?: string;
  decimals?: number;
}) {
  const activeLocale = useLocale();
  const resolvedLocale = locale ?? activeLocale;
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return <span className="tabular-nums">{formatPrice(value, currency, resolvedLocale, decimals)}</span>;
}

/** Transaction type badge for the journal. */
export function TransactionTypeBadge({ type }: { type: string }) {
  const t = useTranslations("transactions");
  const key = transactionTypeLabelKey(type);
  const tone =
    type === "purchase" || type === "self-production"
      ? "bg-primary/10 text-primary"
      : type === "consume"
        ? "bg-destructive/10 text-destructive"
        : "bg-muted text-muted-foreground";
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", tone)}>
      {t(key)}
    </span>
  );
}

/** i18n key of a transaction type's label (column filter text). */
export function transactionTypeLabelKey(
  type: string,
):
  | "typePurchase"
  | "typeConsume"
  | "typeInventoryCorrection"
  | "typeTransfer"
  | "typeProductOpened"
  | "typeSelfProduction"
  | "typeStockEdit"
  | "typeAll" {
  switch (type) {
    case "purchase":
      return "typePurchase";
    case "consume":
      return "typeConsume";
    case "inventory-correction":
      return "typeInventoryCorrection";
    case "transfer":
    case "transfer_from":
    case "transfer_to":
      return "typeTransfer";
    case "product-opened":
      return "typeProductOpened";
    case "self-production":
      return "typeSelfProduction";
    case "stock-edit":
    case "stock-edit-new":
    case "stock-edit-removed":
      return "typeStockEdit";
    default:
      return "typeAll";
  }
}

/** Table columns of the stock overview (iteration #50 — moved out of
 *  stock-overview.tsx for the 500-line budget, RULES.md 1.11): «Срок» is a
 *  DATE column (day/range funnel), «Кол-во»/«Значение» sort numerically.
 *  Callers wrap the result in useMemo keyed on t. */
export function stockColumns(
  t: ReturnType<typeof useTranslations>,
): {
  header: string;
  filterText?: (item: StockItemView) => string;
  filterDate?: (item: StockItemView) => string | null;
  sortValue: (item: StockItemView) => string | number | null;
}[] {
  return [
    {
      header: t("colProduct"),
      filterText: (item: StockItemView) => item.name,
      sortValue: (item: StockItemView) => item.name,
    },
    {
      header: t("colAmount"),
      sortValue: (item: StockItemView) => item.amount,
    },
    {
      header: t("colDue"),
      filterDate: (item: StockItemView) => (item.dueStatus === "never" ? null : item.dueDate),
      sortValue: (item: StockItemView) => (item.dueStatus === "never" ? null : item.dueDate),
    },
    {
      header: t("colLocation"),
      filterText: (item: StockItemView) => item.location,
      sortValue: (item: StockItemView) => item.location,
    },
    {
      header: t("colValue"),
      sortValue: (item: StockItemView) => item.value,
    },
  ];
}
