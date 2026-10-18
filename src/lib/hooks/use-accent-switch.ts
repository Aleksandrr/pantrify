"use client";

import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { accentCookieName, defaultAccent, type Accent } from "@/lib/accent";

/**
 * Optimistic accent switching (design.md §8.2): the CSS for every palette is
 * already on the page, so a click applies `data-accent` on <html> in the same
 * frame and notifies subscribers through a tiny external store. The cookie
 * (for SSR on the next load) and a router.refresh() run in the background —
 * they never block the click, so the picker cannot "stick".
 */

const ACCENT_EVENT = "kladovaya-accent-change";

function subscribeAccent(callback: () => void): () => void {
  window.addEventListener(ACCENT_EVENT, callback);
  return () => window.removeEventListener(ACCENT_EVENT, callback);
}

/** Reactive accent: reads <html data-accent>, re-renders on change events. */
export function useActiveAccent(): Accent {
  return useSyncExternalStore(
    subscribeAccent,
    () => {
      const value = document.documentElement.dataset.accent;
      return (value === undefined ? defaultAccent : value) as Accent;
    },
    () => defaultAccent,
  );
}

export function useAccentSwitch(): (accent: Accent) => void {
  const router = useRouter();
  return (accent) => {
    document.cookie = `${accentCookieName}=${accent};path=/;max-age=${60 * 60 * 24 * 365};samesite=strict`;
    document.documentElement.dataset.accent = accent;
    window.dispatchEvent(new Event(ACCENT_EVENT));
    // Background SSR sync — safe: the dataset already holds the new value,
    // so any server re-render renders the same accent.
    void router.refresh();
  };
}
