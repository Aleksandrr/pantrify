"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback } from "react";

/** Client-side view routing via query params (single-route app shell, ADR-0002). */

export const views = ["stock", "product", "shopping", "recipes", "recipe", "household", "history", "master", "scanner", "settings"] as const;

export type View = (typeof views)[number];

export function parseView(value: string | null | undefined): View {
  return views.includes(value as View) ? (value as View) : "stock";
}

export function parseId(value: string | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export function useViewRouter(): {
  view: View;
  productId: number | null;
  navigate: (view: View, productId?: number) => void;
  replace: (view: View, productId?: number) => void;
} {
  const params = useSearchParams();
  const router = useRouter();
  const view = parseView(params.get("view"));
  const productId = parseId(params.get("id"));

  const buildUrl = (nextView: View, nextProductId?: number): string => {
    const search = new URLSearchParams();
    if (nextView !== "stock") search.set("view", nextView);
    if (nextProductId !== undefined) search.set("id", String(nextProductId));
    const query = search.toString();
    return query.length > 0 ? `/?${query}` : "/";
  };

  const navigate = useCallback(
    (nextView: View, nextProductId?: number) => {
      router.push(buildUrl(nextView, nextProductId), { scroll: false });
    },
    [router],
  );

  const replace = useCallback(
    (nextView: View, nextProductId?: number) => {
      router.replace(buildUrl(nextView, nextProductId), { scroll: false });
    },
    [router],
  );

  return { view, productId, navigate, replace };
}
