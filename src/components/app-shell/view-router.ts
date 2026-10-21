"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Client-side view routing via query params (single-route app shell, ADR-0002). */

export const views = [
  "dashboard",
  "stock",
  "product",
  "shopping",
  "recipes",
  "recipe",
  "household",
  "calendar",
  "assets",
  "history",
  "master",
  "scanner",
  "settings",
] as const;

export type View = (typeof views)[number];

/** Deep-linkable household tabs (chores / tasks / batteries / equipment). */
export type HouseholdTab = "chores" | "tasks" | "batteries" | "equipment";

/** Views whose tab is deep-linkable via ?tab=. */
export type ViewTab = "mealPlan" | HouseholdTab;

const HOUSEHOLD_TABS: readonly string[] = ["chores", "tasks", "batteries", "equipment"];

/** Stock status filter deep-link (?status=) — the dashboard stock widgets
 *  navigate here with a pre-applied filter. */
export const STOCK_STATUSES = ["all", "ok", "due_soon", "overdue", "below_min", "opened"] as const;
export type StockStatusParam = (typeof STOCK_STATUSES)[number];

export function parseView(value: string | null | undefined): View {
  return views.includes(value as View) ? (value as View) : "dashboard";
}

/** Map any view to the nav item that highlights for it (product → stock,
 *  recipe → recipes, history → transactions). Used by the desktop sidebar,
 *  the bottom bar and the «Ещё» sheet — one place, one convention. */
export function navKey(
  view: View,
): "dashboard" | "stock" | "shopping" | "recipes" | "household" | "calendar" | "assets" | "transactions" | "master" | "scanner" | "settings" {
  switch (view) {
    case "history":
      return "transactions";
    case "product":
      return "stock";
    case "recipe":
      return "recipes";
    default:
      return view;
  }
}

export function parseStockStatus(value: string | null | undefined, view: View): StockStatusParam {
  if (view !== "stock") return "all";
  return STOCK_STATUSES.includes(value as StockStatusParam) ? (value as StockStatusParam) : "all";
}

export function parseId(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseTab(value: string | null | undefined, view: View): ViewTab | null {
  if (value === "mealPlan" && (view === "recipes" || view === "recipe")) return "mealPlan";
  if (view === "household" && HOUSEHOLD_TABS.includes(value ?? "")) return value as HouseholdTab;
  return null;
}

/** ?entity= — userentity name (slug) for the assets view. */
export function parseEntity(value: string | null | undefined, view: View): string | null {
  if (view !== "assets") return null;
  if (value === null || value === undefined) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= 128 && /^[a-z0-9-]+$/i.test(trimmed) ? trimmed.toLowerCase() : null;
}

export function useViewRouter(): {
  view: View;
  productId: number | null;
  tab: ViewTab | null;
  entity: string | null;
  stockStatus: StockStatusParam;
  navigate: (view: View, productId?: number, tab?: ViewTab, entity?: string, stockStatus?: StockStatusParam) => void;
  replace: (view: View, productId?: number, tab?: ViewTab, entity?: string, stockStatus?: StockStatusParam) => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const view = parseView(params.get("view"));
  const productId = parseId(params.get("id"));
  const tab = parseTab(params.get("tab"), view);
  const entity = parseEntity(params.get("entity"), view);
  const stockStatus = parseStockStatus(params.get("status"), view);

  const buildUrl = (
    nextView: View,
    nextProductId?: number,
    nextTab?: ViewTab,
    nextEntity?: string,
    nextStockStatus?: StockStatusParam,
  ): string => {
    const search = new URLSearchParams();
    if (nextView !== "dashboard") search.set("view", nextView);
    if (nextProductId !== undefined) search.set("id", String(nextProductId));
    if (nextTab !== undefined && (nextView === "recipes" || nextView === "recipe" || nextView === "household")) {
      search.set("tab", nextTab);
    }
    if (nextEntity !== undefined && nextView === "assets") search.set("entity", nextEntity);
    if (nextStockStatus !== undefined && nextStockStatus !== "all" && nextView === "stock") {
      search.set("status", nextStockStatus);
    }
    const query = search.toString();
    return query.length > 0 ? `/?${query}` : "/";
  };

  const navigate = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab, nextEntity?: string, nextStockStatus?: StockStatusParam) => {
      router.push(buildUrl(nextView, nextProductId, nextTab, nextEntity, nextStockStatus), { scroll: false });
    },
    [router],
  );

  const replace = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab, nextEntity?: string, nextStockStatus?: StockStatusParam) => {
      router.replace(buildUrl(nextView, nextProductId, nextTab, nextEntity, nextStockStatus), { scroll: false });
    },
    [router],
  );

  return { view, productId, tab, entity, stockStatus, navigate, replace };
}
