"use client";

import { AlertTriangle, CircleOff, Clock3 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { type DueStatus, daysUntil } from "@/lib/stock-logic";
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

export function StatChip({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warning" | "destructive";
}) {
  return (
    <div className="rounded-xl border bg-card px-3 py-2.5">
      <p
        className={cn(
          "text-lg font-bold leading-tight tabular-nums",
          tone === "warning" && "text-warning",
          tone === "destructive" && "text-destructive",
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 truncate text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

export function ValueText({ value, currency }: { value: number | null; currency: string }) {
  const locale = useLocale();
  if (value === null) return <span className="text-muted-foreground">—</span>;
  return <span className="tabular-nums">{formatPrice(value, currency, locale)}</span>;
}

/** Transaction type badge for the journal. */
export function TransactionTypeBadge({ type }: { type: string }) {
  const t = useTranslations("transactions");
  const key = txTypeLabelKey(type);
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

function txTypeLabelKey(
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
