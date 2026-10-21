"use client";

import { useSyncExternalStore } from "react";
import type { PermissionName } from "@/lib/grocy/permissions";
import type { View } from "./view-router";

/**
 * Bottom navigation bar config (plan 016 phase 2, iteration #18): four
 * user-assignable slots + a fixed «Ещё» overflow sheet. The pool is the eight
 * primary navigation views; iteration #20 also lets a CUSTOM ASSET SECTION
 * (userentity with show_in_sidebar_menu) occupy a slot — stored as
 * `entity:<name>` — so a personal section is reachable without opening «Ещё».
 *
 * Storage follows the sidebar pattern: localStorage + a custom event for
 * same-tab updates and the storage event for cross-tab ones. Device-local on
 * purpose — a bottom bar is a per-device affordance, unlike Grocy-synced
 * user_settings.
 */

/** Views that can occupy a bottom bar slot. */
export type TabView = Extract<
  View,
  "dashboard" | "stock" | "shopping" | "recipes" | "household" | "calendar" | "scanner" | "master"
>;

/** A slot's value: a pool view, or a pinned custom asset section. */
export type TabSlot = TabView | `entity:${string}`;

/** The assignable pool, in navigation order (the «Ещё» sheet lists the rest). */
export const TABBAR_POOL: readonly { view: TabView; permission?: PermissionName; household?: boolean }[] = [
  { view: "dashboard" },
  { view: "stock", permission: "STOCK" },
  { view: "shopping", permission: "SHOPPINGLIST" },
  { view: "recipes", permission: "RECIPES" },
  { view: "household", household: true },
  { view: "calendar", permission: "CALENDAR" },
  { view: "scanner" },
  { view: "master", permission: "MASTER_DATA_EDIT" },
];

const POOL_VIEWS: readonly TabView[] = TABBAR_POOL.map((item) => item.view);

/** Mirrors view-router's ?entity= slug rule (lowercase ascii slugs). */
const ENTITY_SLOT = /^entity:([a-z0-9-]+)$/;

/** Parse a stored slot value; unknown views and bad entity slugs → null. */
export function parseTabSlot(raw: unknown): TabSlot | null {
  if (typeof raw !== "string") return null;
  if ((POOL_VIEWS as readonly string[]).includes(raw)) return raw as TabView;
  const match = ENTITY_SLOT.exec(raw);
  return match === null ? null : (`entity:${match[1]}` as TabSlot);
}

/** Permission gate shared by the bar, the «Ещё» sheet and the settings
 *  selects (mirrors the desktop sidebar's scoping). */
export function tabItemAllowed(
  item: { permission?: PermissionName; household?: boolean },
  can: (permission: PermissionName) => boolean,
  canHousehold: boolean,
): boolean {
  return (item.permission === undefined || can(item.permission)) && (!item.household || canHousehold);
}

/** The default bar mirrors iteration #16's four core tabs; the scanner and
 *  everything else live in «Ещё» until the user assigns them. */
export const DEFAULT_TABBAR: readonly TabView[] = ["stock", "shopping", "recipes", "household"];

export const TABBAR_STORAGE_KEY = "kladovaya-tabbar";
const TABBAR_EVENT = "kladovaya-tabbar-change";

function subscribeTabbar(callback: () => void): () => void {
  window.addEventListener(TABBAR_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(TABBAR_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/**
 * Parse and sanitize the stored config (localStorage is an external input):
 * unknown slugs are dropped, duplicates merged, then missing slots are padded
 * from the defaults — the result is ALWAYS exactly four slots.
 */
export function parseTabbar(raw: string | null): readonly TabSlot[] {
  let parsed: unknown = null;
  if (raw !== null) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!Array.isArray(parsed)) return DEFAULT_TABBAR;
  const slots = parsed
    .map((entry) => parseTabSlot(entry))
    .filter((slot): slot is TabSlot => slot !== null);
  const unique: TabSlot[] = [...new Set(slots)];
  for (const fallback of DEFAULT_TABBAR) {
    if (unique.length >= DEFAULT_TABBAR.length) break;
    if (!unique.includes(fallback)) unique.push(fallback);
  }
  return unique.slice(0, DEFAULT_TABBAR.length);
}

export function serializeTabbar(slots: readonly TabSlot[]): string {
  return JSON.stringify(slots.slice(0, DEFAULT_TABBAR.length));
}

/** The cached snapshot keeps useSyncExternalStore's referential stability
 *  (a fresh array per read would loop React into infinite re-renders). */
let cachedRaw: string | null = null;
let cachedValue: readonly TabSlot[] = DEFAULT_TABBAR;

function tabbarSnapshot(): readonly TabSlot[] {
  const raw = window.localStorage.getItem(TABBAR_STORAGE_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedValue = parseTabbar(raw);
  }
  return cachedValue;
}

/** The bottom bar's current four slots (SSR renders the defaults). */
export function useTabbar(): readonly TabSlot[] {
  return useSyncExternalStore(subscribeTabbar, tabbarSnapshot, () => DEFAULT_TABBAR);
}

/** Write a new config and notify every subscriber. */
export function saveTabbar(slots: readonly TabSlot[]): void {
  window.localStorage.setItem(TABBAR_STORAGE_KEY, serializeTabbar(slots));
  window.dispatchEvent(new Event(TABBAR_EVENT));
}

/** Drop the stored config — the defaults take over. */
export function resetTabbar(): void {
  window.localStorage.removeItem(TABBAR_STORAGE_KEY);
  window.dispatchEvent(new Event(TABBAR_EVENT));
}
