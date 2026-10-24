"use client";

import { ShoppingCart } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { weeklyExpenses, type StoreExpense } from "./dashboard-logic";
import { ExpenseChart } from "./expense-chart";
import { WidgetCard } from "./dashboard-cards";
import type { DashboardTarget } from "./dashboard-view";
import { cn } from "@/lib/utils";

/**
 * «Расходы на покупки» widget (split from dashboard-grid to keep it under
 * the 500-line limit, iteration #42). Iteration #38: the expenses widget is
 * a real SVG LINE chart (line + area + hover tooltip), same ink as the price
 * chart — the CSS bars survive only in the due-timeline widget. Iteration
 * #39: the card is a container (not a button — it holds interactive
 * children): store chips scope the line chart to «все или только
 * выбранный», and each breakdown row opens the purchases journal
 * pre-filtered to that store.
 */

export interface ExpensesWidgetProps {
  expenses: ReturnType<typeof weeklyExpenses>;
  expensesTotal: number;
  /** Iteration #39: per-store breakdown + the store scope of the line chart. */
  storeExpenses: StoreExpense[];
  storeFilter: number | null;
  storeFilterName: string | null;
  logLoading: boolean;
  onStoreFilter: (store: number | null) => void;
  onNavigate: (target: DashboardTarget) => void;
  price: (value: number) => string;
}

export function ExpensesWidget({
  expenses,
  expensesTotal,
  storeExpenses,
  storeFilter,
  storeFilterName,
  logLoading,
  onStoreFilter,
  onNavigate,
  price,
}: ExpensesWidgetProps) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const storeRows = storeExpenses.slice(0, 5);
  const maxStoreTotal = storeExpenses[0]?.total ?? 0;

  return (
    <WidgetCard label={t("expensesChart", { weeks: 8 })} icon={ShoppingCart} span="wide" loading={logLoading}>
      <span className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1.5">
        <span className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="min-w-0 truncate">
            {t("expensesChartSub", { weeks: 8 })}
            {storeFilterName !== null && ` · ${storeFilterName}`}
          </span>
          <span className="shrink-0 font-medium tabular-nums">{price(expensesTotal)}</span>
        </span>
        <ExpenseChart
          expenses={expenses}
          price={price}
          locale={locale}
          ariaLabel={`${t("expensesChart", { weeks: 8 })}: ${price(expensesTotal)}`}
        />
        {storeExpenses.length > 0 && (
          <>
            {/* Store chips: «Все» or one store — the line chart's scope. */}
            <span role="group" aria-label={t("storeScopeLabel")} className="flex min-w-0 flex-wrap gap-1">
              <button
                type="button"
                aria-pressed={storeFilter === null}
                onClick={() => onStoreFilter(null)}
                className={cn(
                  "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  storeFilter === null
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {t("storeScopeAll")}
              </button>
              {storeExpenses.map((row) => (
                <button
                  key={row.storeId ?? "none"}
                  type="button"
                  aria-pressed={storeFilter === row.storeId}
                  onClick={() => onStoreFilter(storeFilter === row.storeId ? null : row.storeId)}
                  className={cn(
                    "min-w-0 max-w-32 truncate rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    storeFilter === row.storeId
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  {row.name}
                </button>
              ))}
            </span>
            {/* Breakdown rows: click → the purchases journal of this store.
                No role overrides — a role="listitem" would REPLACE the
                button's implicit role and break keyboard/AT semantics. */}
            <span role="group" aria-label={t("storeBreakdownLabel")} className="flex min-w-0 flex-col gap-0.5">
              {storeRows.map((row) => (
                <button
                  key={row.storeId ?? "none"}
                  type="button"
                  className="group/row flex w-full flex-col gap-1 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  aria-label={t("storeRowAria", { store: row.name, total: price(row.total) })}
                  onClick={() => onNavigate({ kind: "historyStore", store: row.storeId ?? "none" })}
                >
                  <span className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate font-medium">{row.name}</span>
                    <span className="shrink-0 tabular-nums text-muted-foreground group-hover/row:text-foreground">{price(row.total)}</span>
                  </span>
                  <span className="block h-1 w-full overflow-hidden rounded-full bg-muted">
                    <span
                      className="block h-full rounded-full bg-primary/70"
                      style={{ width: maxStoreTotal > 0 ? `${Math.max(2, Math.round((row.total / maxStoreTotal) * 100))}%` : "0%" }}
                    />
                  </span>
                </button>
              ))}
              {storeExpenses.length > storeRows.length && (
                <span className="px-1 text-[11px] text-muted-foreground">
                  {t("storeRowsMore", { count: storeExpenses.length - storeRows.length })}
                </span>
              )}
            </span>
          </>
        )}
      </span>
    </WidgetCard>
  );
}
