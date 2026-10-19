"use client";

import { LayoutGrid, List, Settings2, Table2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * List display settings (iteration #11): every entity list offers three
 * layouts — cards (the default, exactly as before), a classic table and a
 * compact dense list — plus pagination with a page size, like Grocy's own
 * data tables. Preferences are per-list and local to the device.
 */

export type ListMode = "cards" | "table" | "compact";
export type ListPageSize = 10 | 25 | 50 | 100 | "all";

export interface ListPrefs {
  mode: ListMode;
  pageSize: ListPageSize;
}

export const PAGE_SIZE_OPTIONS: readonly ListPageSize[] = [10, 25, 50, 100, "all"] as const;

const DEFAULTS: ListPrefs = { mode: "cards", pageSize: 25 };

const EVENT = "kladovaya-list-prefs-change";

function storageKey(listKey: string): string {
  return `kladovaya-list-${listKey}`;
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readPrefs(listKey: string, defaults: Partial<ListPrefs>): ListPrefs {
  const fallback: ListPrefs = { ...DEFAULTS, ...defaults };
  try {
    const raw = window.localStorage.getItem(storageKey(listKey));
    if (raw === null) return fallback;
    const parsed = JSON.parse(raw) as Partial<ListPrefs>;
    const mode =
      parsed.mode === "cards" || parsed.mode === "table" || parsed.mode === "compact" ? parsed.mode : fallback.mode;
    const pageSize = PAGE_SIZE_OPTIONS.includes(parsed.pageSize as ListPageSize)
      ? (parsed.pageSize as ListPageSize)
      : fallback.pageSize;
    return { mode, pageSize };
  } catch {
    return fallback;
  }
}

export function useListPrefs(
  listKey: string,
  defaults: Partial<ListPrefs> = {},
): ListPrefs & { setMode: (mode: ListMode) => void; setPageSize: (size: ListPageSize) => void } {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => JSON.stringify(readPrefs(listKey, defaults)),
    () => JSON.stringify({ ...DEFAULTS, ...defaults }),
  );
  const prefs = JSON.parse(snapshot) as ListPrefs;

  const write = (next: ListPrefs): void => {
    window.localStorage.setItem(storageKey(listKey), JSON.stringify(next));
    window.dispatchEvent(new Event(EVENT));
  };

  return {
    ...prefs,
    setMode: (mode) => write({ ...prefs, mode }),
    setPageSize: (pageSize) => write({ ...prefs, pageSize }),
  };
}

const MODE_ICONS: Record<ListMode, typeof LayoutGrid> = {
  cards: LayoutGrid,
  table: Table2,
  compact: List,
};

const MODE_LABEL_KEYS: Record<ListMode, "mode_cards" | "mode_table" | "mode_compact"> = {
  cards: "mode_cards",
  table: "mode_table",
  compact: "mode_compact",
};

/** The display-settings menu: three layouts + rows per page. */
export function ListDisplayMenu({
  mode,
  pageSize,
  onModeChange,
  onPageSizeChange,
}: {
  mode: ListMode;
  pageSize: ListPageSize;
  onModeChange: (mode: ListMode) => void;
  onPageSizeChange: (size: ListPageSize) => void;
}) {
  const t = useTranslations("list");
  const tCommon = useTranslations("common");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("displayMenu")}
        title={undefined}
        className={cn(
          "flex size-9 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors",
          "hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          "data-[state=open]:bg-accent data-[state=open]:text-foreground",
        )}
      >
        <Settings2 className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("displayMode")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode} onValueChange={(value) => onModeChange(value as ListMode)}>
          {(["cards", "table", "compact"] as const).map((option) => {
            const Icon = MODE_ICONS[option];
            return (
              <DropdownMenuRadioItem key={option} value={option}>
                <Icon className="size-4" aria-hidden />
                {t(MODE_LABEL_KEYS[option])}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("pageSize")}
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={String(pageSize)}
          onValueChange={(value) => onPageSizeChange(value === "all" ? "all" : (Number(value) as ListPageSize))}
        >
          {PAGE_SIZE_OPTIONS.map((option) => (
            <DropdownMenuRadioItem key={String(option)} value={String(option)}>
              {option === "all" ? tCommon("all") : String(option)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Pagination footer: «1–25 из 40» with prev/next, like Grocy's data tables. */
export function ListPagination({
  page,
  pageCount,
  total,
  from,
  to,
  onPage,
}: {
  page: number;
  pageCount: number;
  total: number;
  from: number;
  to: number;
  onPage: (page: number) => void;
}) {
  const t = useTranslations("list");
  if (total === 0 || pageCount <= 1) return null;
  return (
    <nav
      aria-label={t("pagination")}
      className="flex items-center justify-between gap-2 border-t pt-3 text-sm text-muted-foreground"
    >
      <p className="tabular-nums" aria-live="polite">
        {t("range", { from, to, total })}
      </p>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          aria-label={t("pagePrev")}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Button>
        <p className="min-w-16 text-center tabular-nums">{t("pageOf", { page, pageCount })}</p>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-8"
          disabled={page >= pageCount}
          onClick={() => onPage(page + 1)}
          aria-label={t("pageNext")}
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Button>
      </div>
    </nav>
  );
}

/**
 * Pagination state over a filtered list. The page resets when the filters
 * (resetKey) or the page size change — via the adjust-state-during-render
 * pattern, no effects.
 */
export function usePagedItems<T>(items: readonly T[], pageSize: ListPageSize, resetKey: string) {
  const [page, setPage] = useState(1);
  const [lastKey, setLastKey] = useState(resetKey);
  const [lastSize, setLastSize] = useState(pageSize);
  if (lastKey !== resetKey || lastSize !== pageSize) {
    setLastKey(resetKey);
    setLastSize(pageSize);
    setPage(1);
  }

  const size = pageSize === "all" ? Math.max(1, items.length) : pageSize;
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const clamped = Math.min(page, pageCount);
  const from = items.length === 0 ? 0 : (clamped - 1) * size + 1;
  const to = Math.min(clamped * size, items.length);

  return {
    page: clamped,
    pageCount,
    from,
    to,
    total: items.length,
    pageItems: items.slice((clamped - 1) * size, clamped * size),
    setPage,
  };
}
