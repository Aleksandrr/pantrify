"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Client-side view routing via query params (single-route app shell, ADR-0002). */

export const views = ["stock", "product", "shopping", "recipes", "recipe", "household", "history", "master", "scanner", "settings"] as const;

export type View = (typeof views)[number];

/** Views whose tab is deep-linkable via ?tab= (recipes → meal plan). */
export type ViewTab = "mealPlan";

export function parseView(value: string | null | undefined): View {
  return views.includes(value as View) ? (value as View) : "stock";
}

export function parseId(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function parseTab(value: string | null | undefined): ViewTab | null {
  return value === "mealPlan" ? "mealPlan" : null;
}

export function useViewRouter(): {
  view: View;
  productId: number | null;
  tab: ViewTab | null;
  navigate: (view: View, productId?: number, tab?: ViewTab) => void;
  replace: (view: View, productId?: number, tab?: ViewTab) => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const view = parseView(params.get("view"));
  const productId = parseId(params.get("id"));
  const tab = parseTab(params.get("tab"));

  const buildUrl = (nextView: View, nextProductId?: number, nextTab?: ViewTab): string => {
    const search = new URLSearchParams();
    if (nextView !== "stock") search.set("view", nextView);
    if (nextProductId !== undefined) search.set("id", String(nextProductId));
    if (nextTab !== undefined && nextView === "recipes") search.set("tab", nextTab);
    const query = search.toString();
    return query.length > 0 ? `/?${query}` : "/";
  };

  const navigate = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab) => {
      router.push(buildUrl(nextView, nextProductId, nextTab), { scroll: false });
    },
    [router],
  );

  const replace = useCallback(
    (nextView: View, nextProductId?: number, nextTab?: ViewTab) => {
      router.replace(buildUrl(nextView, nextProductId, nextTab), { scroll: false });
    },
    [router],
  );

  return { view, productId, tab, navigate, replace };
}
