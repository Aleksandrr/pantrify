"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Client-side view routing via query params (single-route app shell, ADR-0002). */

export const views = [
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

export function parseView(value: string | null | undefined): View {
  return views.includes(value as View) ? (value as View) : "stock";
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
  navigate: (view: View, productId?: number, tab?: ViewTab, entity?: string) => void;
  replace: (view: View, productId?: number, tab?: ViewTab, entity?: string) => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const view = parseView(params.get("view"));
  const productId = parseId(params.get("id"));
  const tab = parseTab(params.get("tab"), view);
  const entity = parseEntity(params.get("entity"), view);

  const buildUrl = (nextView: View, nextProductId?: number, nextTab?: ViewTab, nextEntity?: string): string => {
    const search = new URLSearchParams();
    if (nextView !== "stock") search.set("view", nextView);
    if (nextProductId !== undefined) search.set("id", String(nextProductId));
    if (nextTab !== undefined && (nextView === "recipes" || nextView === "recipe" || nextView === "household")) {
      search.set("tab", nextTab);
    }
    if (nextEntity !== undefined && nextView === "assets") search.set("entity", nextEntity);
    const query = search.toString();
    return query.length > 0 ? `/?${query}` : "/";
  };

  const navigate = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab, nextEntity?: string) => {
      router.push(buildUrl(nextView, nextProductId, nextTab, nextEntity), { scroll: false });
    },
    [router],
  );

  const replace = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab, nextEntity?: string) => {
      router.replace(buildUrl(nextView, nextProductId, nextTab, nextEntity), { scroll: false });
    },
    [router],
  );

  return { view, productId, tab, entity, navigate, replace };
}
