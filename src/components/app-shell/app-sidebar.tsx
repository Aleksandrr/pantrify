"use client";

import {
  BookOpen,
  CalendarDays,
  ChefHat,
  House,
  LayoutDashboard,
  Package,
  Plus,
  ScanBarcode,
  ShoppingBasket,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { navKey, type View } from "./view-router";
import { usePermissions, useCanHousehold } from "@/modules/user/use-permissions";
import type { PermissionName } from "@/lib/grocy/permissions";
import { AssetIcon } from "@/modules/assets/asset-icon";
import type { Userentity } from "@/lib/grocy/schemas/custom";
import { cn } from "@/lib/utils";

interface NavItem {
  view: View;
  icon: typeof Package;
  permission?: PermissionName;
  household?: boolean;
}

/** Desktop sidebar (iteration #12): the dashboard is the landing view; the
 *  collapse button lives in the header (right of the account avatar), the
 *  sidebar keeps only the brand and navigation. Custom assets (userentities
 *  with show_in_sidebar_menu) keep their own group — Grocy's own sidebar
 *  pattern. Items outside the user's permission scope are hidden (Grocy's own
 *  sidebar does the same via permission-XXX classes). */
const NAV_ITEMS: NavItem[] = [
  { view: "dashboard", icon: LayoutDashboard },
  { view: "stock", icon: Package, permission: "STOCK" },
  { view: "shopping", icon: ShoppingBasket, permission: "SHOPPINGLIST" },
  { view: "recipes", icon: ChefHat, permission: "RECIPES" },
  { view: "household", icon: House, household: true },
  { view: "calendar", icon: CalendarDays, permission: "CALENDAR" },
  { view: "master", icon: BookOpen, permission: "MASTER_DATA_EDIT" },
];

const SIDEBAR_STORAGE_KEY = "kladovaya-sidebar";
const SIDEBAR_EVENT = "kladovaya-sidebar-change";

function subscribeSidebar(callback: () => void): () => void {
  window.addEventListener(SIDEBAR_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(SIDEBAR_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** Collapsible sidebar state lives in localStorage; useSyncExternalStore
 *  avoids setState-in-effect and SSR renders the expanded default. */
export function useSidebarRail(): [boolean, () => void] {
  const rail = useSyncExternalStore(
    subscribeSidebar,
    () => window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "rail",
    () => false,
  );
  const toggle = (): void => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, rail ? "expanded" : "rail");
    window.dispatchEvent(new Event(SIDEBAR_EVENT));
  };
  return [rail, toggle];
}

export function SidebarNav({
  current,
  rail,
  onNavigate,
  entities,
  onNewEntity,
  currentEntityName,
}: {
  current: View;
  rail: boolean;
  onNavigate: (view: View, entityName?: string) => void;
  entities: Userentity[];
  onNewEntity: () => void;
  currentEntityName: string | null;
}) {
  const t = useTranslations("nav");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const sidebarEntities = entities.filter((entity) => entity.show_in_sidebar_menu === true);
  const navItems = NAV_ITEMS.filter(
    (item) => (item.permission === undefined || can(item.permission)) && (!item.household || canHousehold),
  );
  return (
    <nav
      aria-label={t("stock")}
      className={cn("flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto py-4", rail ? "px-1" : "px-3")}
    >
        {navItems.map(({ view, icon: Icon }) => (
          <button
            key={view}
            type="button"
            onClick={() => onNavigate(view)}
            aria-current={current === view ? "page" : undefined}
            aria-label={t(navKey(view))}
            title={undefined}
            className={cn(
              "group relative flex items-center rounded-lg text-sm font-medium transition-colors",
              rail ? "h-10 w-10 justify-center" : "gap-3 px-3 py-2.5",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              current === view
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
            )}
          >
            {!rail && current === view && (
              <span className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-primary" aria-hidden />
            )}
            {rail && current === view && (
              <span className="absolute inset-y-2 left-0 w-1 rounded-full bg-primary" aria-hidden />
            )}
            <Icon
              className={cn("size-4.5 shrink-0 transition-colors", current === view && "text-primary")}
              aria-hidden
            />
            {!rail && t(navKey(view))}
          </button>
        ))}

        {sidebarEntities.length > 0 && can("MASTER_DATA_EDIT") && (
          <>
            <div className={cn("mt-3 flex items-center justify-between gap-2", rail ? "justify-center px-0" : "px-3")}>
              <p className={cn("text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70", rail && "sr-only")}>
                {t("assets")}
              </p>
              {!rail && (
                <button
                  type="button"
                  onClick={onNewEntity}
                  aria-label={t("newEntity")}
                  className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Plus className="size-3.5" aria-hidden />
                </button>
              )}
            </div>
            {sidebarEntities.map((entity) => {
              const active = current === "assets" && currentEntityName === entity.name;
              return (
                <button
                  key={entity.id}
                  type="button"
                  onClick={() => onNavigate("assets", entity.name)}
                  aria-current={active ? "page" : undefined}
                  aria-label={entity.caption}
                  title={undefined}
                  className={cn(
                    "group relative flex items-center rounded-lg text-sm font-medium transition-colors",
                    rail ? "h-10 w-10 justify-center" : "gap-3 px-3 py-2.5",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    active
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                  )}
                >
                  {active && !rail && (
                    <span className="absolute inset-y-1.5 left-0 w-1 rounded-full bg-primary" aria-hidden />
                  )}
                  <AssetIcon cssClass={entity.icon_css_class} className={cn("size-4.5", active && "text-primary")} />
                  {!rail && <span className="truncate">{entity.caption}</span>}
                </button>
              );
            })}
          </>
        )}

        <button
          type="button"
          onClick={() => onNavigate("scanner")}
          aria-current={current === "scanner" ? "page" : undefined}
          aria-label={t("scanner")}
          className={cn(
            "mt-2 flex items-center rounded-lg border border-dashed border-primary/40 text-sm font-medium transition-colors",
            rail ? "h-10 w-10 justify-center" : "gap-3 px-3 py-2.5",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            current === "scanner"
              ? "bg-primary text-primary-foreground"
              : "text-primary hover:bg-primary/10",
          )}
        >
          <ScanBarcode className="size-4.5 shrink-0" aria-hidden />
          {!rail && t("scanner")}
        </button>
      </nav>
  );
}

/** Content-level swipe (plan 016 phase 2, A3 — corrected in iteration #20):
 *  a horizontal swipe over the content switches the CURRENT view's primary
 *  segmented control (see swipe-tabs.ts) — NOT the bottom bar views. Strictly
 *  passive listeners — no preventDefault, no programmatic scrolling — so
 *  vertical page scrolling and scrollable rows are never hijacked. Swipes
 *  starting inside horizontally scrollable elements (chip rows, tab strips,
 *  tables) are ignored: those pan themselves. Views without a registered
 *  tab strip ignore horizontal swipes entirely. */
