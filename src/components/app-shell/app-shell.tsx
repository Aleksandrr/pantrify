"use client";

import {
  BookOpen,
  CalendarDays,
  ChefHat,
  House,
  LayoutDashboard,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScanBarcode,
  ShoppingBasket,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { navKey, useViewRouter, type View } from "./view-router";
import { TABBAR_POOL, tabItemAllowed, useTabbar, type TabView } from "./tabbar";
import { getSwipeTabTarget } from "./swipe-tabs";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { SwRegister } from "@/components/pwa/sw-register";
import { BrandMark } from "@/components/illustrations/illustrations";
import { QueueSyncController } from "@/modules/offline/queue-sync-controller";
import { useOfflineQueue } from "@/modules/offline/use-offline-queue";
import { UserMenuButton } from "@/modules/user/user-menu";
import { usePermissions, useCanHousehold } from "@/modules/user/use-permissions";
import type { PermissionName } from "@/lib/grocy/permissions";
import { useUserentities } from "@/modules/master-data/use-custom-data";
import { UserentityDialog } from "@/modules/assets/asset-dialogs";
import { ReportsDialog } from "@/modules/reports/reports-dialog";
import { AssetIcon } from "@/modules/assets/asset-icon";
import type { Userentity } from "@/lib/grocy/schemas/custom";

const DashboardView = lazy(() =>
  import("@/modules/dashboard/dashboard-view").then((m) => ({ default: m.DashboardView })),
);
const StockOverview = lazy(() =>
  import("@/modules/stock/stock-overview").then((m) => ({ default: m.StockOverview })),
);
const ProductDetail = lazy(() =>
  import("@/modules/stock/product-detail").then((m) => ({ default: m.ProductDetail })),
);
const ShoppingView = lazy(() =>
  import("@/modules/shopping/shopping-view").then((m) => ({ default: m.ShoppingView })),
);
const RecipesView = lazy(() =>
  import("@/modules/recipes/recipes-view").then((m) => ({ default: m.RecipesView })),
);
const RecipeDetail = lazy(() =>
  import("@/modules/recipes/recipe-detail").then((m) => ({ default: m.RecipeDetail })),
);
const HouseholdView = lazy(() =>
  import("@/modules/household/household-view").then((m) => ({ default: m.HouseholdView })),
);
const CalendarView = lazy(() =>
  import("@/modules/calendar/calendar-view").then((m) => ({ default: m.CalendarView })),
);
const AssetView = lazy(() =>
  import("@/modules/assets/asset-view").then((m) => ({ default: m.AssetView })),
);
const TransactionsView = lazy(() =>
  import("@/modules/stock/transactions-view").then((m) => ({ default: m.TransactionsView })),
);
const MasterDataView = lazy(() =>
  import("@/modules/master-data/master-data-view").then((m) => ({ default: m.MasterDataView })),
);
const ScannerView = lazy(() =>
  import("@/modules/scanner/scanner-view").then((m) => ({ default: m.ScannerView })),
);
const SettingsView = lazy(() =>
  import("@/modules/settings/settings-view").then((m) => ({ default: m.SettingsView })),
);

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

/** Icons for the assignable bottom bar pool (iteration #18): the scanner
 *  lost its fixed center FAB (audit A4) and became a regular slot item. */
const TAB_ICONS: Record<TabView, typeof Package> = {
  dashboard: LayoutDashboard,
  stock: Package,
  shopping: ShoppingBasket,
  recipes: ChefHat,
  household: House,
  calendar: CalendarDays,
  scanner: ScanBarcode,
  master: BookOpen,
};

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
function useSidebarRail(): [boolean, () => void] {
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

function OfflineBanner() {
  const t = useTranslations("common");
  const tQueue = useTranslations("queue");
  const online = useOnlineStatus();
  const { pendingCount } = useOfflineQueue();
  if (online) return null;
  return (
    <div
      role="status"
      className="bg-warning text-warning-foreground flex flex-wrap items-center justify-center gap-x-2 px-4 py-1.5 text-center text-xs font-medium"
    >
      <span>{t("offline")}</span>
      {pendingCount > 0 && <span aria-live="polite">· {tQueue("pendingBadge", { count: pendingCount })}</span>}
    </div>
  );
}

function SidebarNav({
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
function useSwipeNavigation(container: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = container.current;
    if (el === null) return;
    const THRESHOLD_PX = 64;
    const MAX_MS = 800;
    let startX = 0;
    let startY = 0;
    let startedAt = 0;
    let cancelled = false;
    let fired = false;

    const insideHorizontalScroller = (target: EventTarget | null): boolean => {
      let node = target instanceof Element ? target : null;
      while (node !== null && node !== el) {
        const overflowX = window.getComputedStyle(node).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") return true;
        node = node.parentElement;
      }
      return false;
    };

    const onTouchStart = (event: TouchEvent): void => {
      fired = false;
      if (event.touches.length !== 1) {
        cancelled = true;
        return;
      }
      cancelled = insideHorizontalScroller(event.target);
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
      startedAt = Date.now();
    };
    const onTouchMove = (event: TouchEvent): void => {
      if (cancelled || fired) return;
      const dx = (event.touches[0]?.clientX ?? 0) - startX;
      const dy = (event.touches[0]?.clientY ?? 0) - startY;
      // A clear vertical intent cancels — the user is scrolling the page.
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) cancelled = true;
    };
    const onTouchEnd = (event: TouchEvent): void => {
      if (cancelled || fired) return;
      const touch = event.changedTouches[0];
      if (touch === undefined) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy) * 2 || Date.now() - startedAt > MAX_MS) return;
      const target = getSwipeTabTarget();
      if (target === null) return;
      const index = target.values.indexOf(target.current);
      if (index === -1) return;
      // Swipe left = the right-hand neighbour, like turning a page.
      const delta = dx < 0 ? 1 : -1;
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= target.values.length) return;
      fired = true;
      target.step(delta);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [container]);
}

/** One rendered bar button: either a pool view or a pinned custom asset
 *  section (iteration #20) — both get the pill active marker. */
type BottomNavItem =
  | { kind: "view"; view: TabView; icon: typeof Package; label: string }
  | { kind: "entity"; name: string; iconCssClass: string | null; label: string };

function BottomNav({
  current,
  currentEntityName,
  entities,
  onNavigate,
  onOpenMore,
}: {
  current: View;
  currentEntityName: string | null;
  entities: Userentity[];
  onNavigate: (view: View, entityName?: string) => void;
  onOpenMore: () => void;
}) {
  const t = useTranslations("nav");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const tabbar = useTabbar();
  const items: BottomNavItem[] = tabbar.flatMap((slot): BottomNavItem[] => {
    if (slot.startsWith("entity:")) {
      // A pinned section renders only while its userentity exists AND keeps
      // show_in_sidebar_menu (the same flag the sidebar and «Ещё» follow).
      const entity = entities.find(
        (item) => item.name === slot.slice("entity:".length) && item.show_in_sidebar_menu === true,
      );
      return entity === undefined
        ? []
        : [{ kind: "entity", name: entity.name, iconCssClass: entity.icon_css_class, label: entity.caption }];
    }
    const pool = TABBAR_POOL.find((item) => item.view === slot);
    if (pool === undefined || !tabItemAllowed(pool, can, canHousehold)) return [];
    return [{ kind: "view", view: pool.view, icon: TAB_ICONS[pool.view], label: t(navKey(pool.view)) }];
  });
  const isItemActive = (item: BottomNavItem): boolean =>
    item.kind === "view"
      ? navKey(current) === item.view
      : current === "assets" && currentEntityName === item.name;
  // «Ещё» is active whenever the open view/section is not one of the bar's own.
  const moreActive = !items.some(isItemActive);
  return (
    <nav
      aria-label={t("stock")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div
        className="grid items-end px-1.5"
        style={{ gridTemplateColumns: `repeat(${Math.max(items.length, 1) + 1}, minmax(0, 1fr))` }}
      >
        {items.map((item) => (
          <BottomTab key={item.kind === "view" ? item.view : `entity:${item.name}`} item={item} active={isItemActive(item)} onNavigate={onNavigate} />
        ))}
        <button
          type="button"
          onClick={onOpenMore}
          aria-current={moreActive ? "page" : undefined}
          aria-label={t("more")}
          className={cn(
            "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-[10px] font-medium leading-none tracking-tight",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            moreActive ? "text-primary" : "text-muted-foreground",
          )}
        >
          <span
            className={cn("flex size-7 items-center justify-center rounded-full transition-colors", moreActive && "bg-primary/15")}
            aria-hidden
          >
            <Menu className={cn("size-5 transition-colors", moreActive && "text-primary")} />
          </span>
          <span className="w-full truncate text-center">{t("more")}</span>
        </button>
      </div>
    </nav>
  );
}

function BottomTab({
  item,
  active,
  onNavigate,
}: {
  item: BottomNavItem;
  active: boolean;
  onNavigate: (view: View, entityName?: string) => void;
}) {
  const label = item.label;
  return (
    <button
      type="button"
      onClick={() =>
        item.kind === "view" ? onNavigate(item.view) : onNavigate("assets", item.name)
      }
      aria-current={active ? "page" : undefined}
      className={cn(
        // 10px + tight tracking so the longest pool label («Справочники»,
        // «Catalogs») fits a 5-slot bar even on 360px — the 0.17 audit's
        // «Покуп…» truncation must never come back. truncate stays as a
        // last-resort guard for hypothetical longer locales.
        "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-[10px] font-medium leading-none tracking-tight",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      {/* Active marker: a Material-style pill behind the icon — color alone
       * was too subtle on the 0.18 audit (plans/016 phase 3 leftover). */}
      <span
        className={cn("flex size-7 items-center justify-center rounded-full transition-colors", active && "bg-primary/15")}
        aria-hidden
      >
        {item.kind === "view" ? (
          <item.icon className={cn("size-5 shrink-0 transition-colors", active && "text-primary")} />
        ) : (
          <AssetIcon cssClass={item.iconCssClass} className={cn("size-5 shrink-0 transition-colors", active && "text-primary")} />
        )}
      </span>
      <span className="w-full truncate text-center">{label}</span>
    </button>
  );
}

/** Mobile «Ещё» overflow sheet (bottom-positioned dialog): every pool view
 *  that is NOT on the bottom bar right now (so assigning a slot reshuffles
 *  the sheet too), custom assets and creating a new asset type. The journal
 *  lives in the account menu (header avatar), like on desktop. Custom
 *  sections highlight only the OPEN one (mirrors the desktop sidebar's
 *  currentEntityName check). */
function MoreSheet({
  open,
  onClose,
  current,
  entities,
  currentEntityName,
  onNavigate,
  onNewEntity,
}: {
  open: boolean;
  onClose: () => void;
  current: View;
  entities: Userentity[];
  currentEntityName: string | null;
  onNavigate: (view: View, entityName?: string) => void;
  onNewEntity: () => void;
}) {
  const t = useTranslations("nav");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const tabbar = useTabbar();
  const sidebarEntities = entities.filter((entity) => entity.show_in_sidebar_menu === true);
  const overflowViews = TABBAR_POOL.filter(
    (item) => !tabbar.includes(item.view) && tabItemAllowed(item, can, canHousehold),
  );
  const go = (view: View, entityName?: string): void => {
    onClose();
    onNavigate(view, entityName);
  };
  return (
    <Dialog open={open} onOpenChange={(next) => (!next ? onClose() : undefined)}>
      <DialogContent
        showCloseButton={false}
        className="rounded-b-none rounded-t-2xl border-t sm:top-auto sm:bottom-0 sm:max-w-md sm:translate-y-0 sm:rounded-b-none sm:rounded-t-2xl"
        bodyClassName="gap-0 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      >
        <div className="mx-auto mb-3 hidden h-1 w-10 rounded-full bg-muted sm:block" aria-hidden />
        {overflowViews.length > 0 && (
          <ul className="max-h-[70dvh] space-y-0.5 overflow-y-auto">
            {overflowViews.map(({ view }) => {
              const Icon = TAB_ICONS[view];
              const active = navKey(current) === view;
              return (
                <li key={view}>
                  <button
                    type="button"
                    onClick={() => go(view)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                      active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4.5" aria-hidden />
                    {t(navKey(view))}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {can("MASTER_DATA_EDIT") && sidebarEntities.length > 0 && (
          <>
            <p className="mt-3 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {t("assets")}
            </p>
            <ul className="mt-1 max-h-[40dvh] space-y-0.5 overflow-y-auto">
              {sidebarEntities.map((entity) => {
                const active = current === "assets" && currentEntityName === entity.name;
                return (
                  <li key={entity.id}>
                    <button
                      type="button"
                      onClick={() => go("assets", entity.name)}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      )}
                    >
                      <AssetIcon cssClass={entity.icon_css_class} className={cn("size-4.5", active && "text-primary")} />
                      <span className="truncate">{entity.caption}</span>
                    </button>
                  </li>
                );
              })}
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onNewEntity();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <span className="flex size-4.5 items-center justify-center rounded-full border border-dashed border-primary/60">
                    <Plus className="size-3" aria-hidden />
                  </span>
                  {t("newEntity")}
                </button>
              </li>
            </ul>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ViewFallback() {
  const t = useTranslations("common");
  return (
    <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground" role="status">
      {t("loading")}
    </div>
  );
}

function AppShellInner() {
  const t = useTranslations();
  const tCommon = useTranslations("common");
  const tStock = useTranslations("stock");
  const tProduct = useTranslations("product");
  const tShopping = useTranslations("shopping");
  const tTransactions = useTranslations("transactions");
  const tRecipes = useTranslations("recipes");
  const tHousehold = useTranslations("household");
  const tCalendar = useTranslations("calendar");
  const tMaster = useTranslations("masterData");
  const tScanner = useTranslations("scanner");
  const tSettings = useTranslations("settings");
  const tNav = useTranslations("nav");
  const { view, productId, tab, entity, stockStatus, navigate } = useViewRouter();

  // Collapsible sidebar (desktop): 256px <-> 56px icon rail (docs/project/design.md §4).
  const [rail, toggleSidebar] = useSidebarRail();

  // Custom assets (userentities) power the sidebar group and the «Ещё» sheet.
  const { data: userentities } = useUserentities();
  const [moreOpen, setMoreOpen] = useState(false);
  const [newEntityDialog, setNewEntityDialog] = useState(false);
  // Reports (iteration #23) — from the account menu on every screen.
  const [reportsOpen, setReportsOpen] = useState(false);

  // A horizontal swipe steps the current view's segmented control (swipe-tabs).
  const mainRef = useRef<HTMLElement>(null);
  useSwipeNavigation(mainRef);

  const activeEntity = useMemo(
    () => (userentities ?? []).find((item) => item.name === entity) ?? null,
    [userentities, entity],
  );

  const title =
    view === "dashboard"
      ? t("app.name")
      : view === "stock"
        ? tStock("title")
        : view === "product"
          ? tProduct("title")
          : view === "shopping"
            ? tShopping("title")
            : view === "recipes" || view === "recipe"
              ? tRecipes("title")
              : view === "household"
                ? tHousehold("title")
                : view === "calendar"
                  ? tCalendar("title")
                  : view === "assets"
                    ? (activeEntity?.caption ?? tNav("assets"))
                    : view === "history"
                      ? tTransactions("title")
                      : view === "master"
                        ? tMaster("title")
                        : view === "scanner"
                          ? tScanner("title")
                          : tSettings("title");

  const onOpenAsset = (recordId: number | null): void => {
    navigate("assets", recordId ?? undefined, undefined, entity ?? undefined);
  };

  const goDashboard = (target: import("@/modules/dashboard/dashboard-view").DashboardTarget): void => {
    switch (target.kind) {
      case "view":
        navigate(target.view);
        return;
      case "householdTab":
        navigate("household", undefined, target.tab);
        return;
      case "stockStatus":
        navigate("stock", undefined, undefined, undefined, target.status);
        return;
      case "mealPlan":
        navigate("recipes", undefined, "mealPlan");
        return;
    }
  };

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <SwRegister />
      <QueueSyncController />
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col overflow-x-hidden border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex",
          rail ? "w-14" : "w-64",
        )}
      >
        {/* Brand — top-left; the collapse button sits in the sidebar header,
            right of the brand (iteration #13). In rail mode the header shows
            the expand button itself — the logo returns on expand. */}
        <div
          className={cn(
            "flex items-center py-5",
            rail ? "justify-center px-1" : "gap-2.5 pl-5 pr-3",
          )}
        >
          {rail ? (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={tCommon("expandSidebar")}
              title={undefined}
              className={cn(
                "flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
                "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              )}
            >
              <PanelLeftOpen className="size-4.5" aria-hidden />
            </button>
          ) : (
            <>
              <BrandMark className="size-9 shrink-0 rounded-xl text-primary" />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-bold">{t("app.name")}</p>
                <p className="truncate text-xs text-muted-foreground">{t("app.tagline")}</p>
              </div>
              <button
                type="button"
                onClick={toggleSidebar}
                aria-label={tCommon("collapseSidebar")}
                title={undefined}
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors",
                  "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                )}
              >
                <PanelLeftClose className="size-4.5" aria-hidden />
              </button>
            </>
          )}
        </div>

        <SidebarNav
          current={view}
          rail={rail}
          entities={userentities ?? []}
          currentEntityName={entity}
          onNewEntity={() => setNewEntityDialog(true)}
          onNavigate={(nextView, entityName) => navigate(nextView, undefined, undefined, entityName)}
        />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/95 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <OfflineBanner />
          <div className="flex h-14 items-center gap-2 px-4 lg:gap-3 lg:px-6">
            {/* Mobile: the brand lives in the header (top-left). */}
            <BrandMark className="size-8 shrink-0 rounded-lg text-primary lg:hidden" />
            <h1 className="min-w-0 flex-1 truncate text-base font-semibold lg:text-lg">{title}</h1>
            {/* Account — avatar + name top-right «like normal systems»: theme,
                journal and settings live in its menu. */}
            <UserMenuButton
              compact
              onNavigateSettings={() => navigate("settings")}
              onNavigateJournal={() => navigate("history")}
              onOpenReports={() => setReportsOpen(true)}
            />
          </div>
        </header>

        <main ref={mainRef} className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-20 pt-4 lg:px-8 lg:pb-10" id="main">
          <Suspense fallback={<ViewFallback />}>
            {view === "dashboard" && <DashboardView onNavigate={goDashboard} />}
            {view === "stock" && (
              <StockOverview
                key={stockStatus}
                initialStatus={stockStatus}
                onOpenProduct={(id) => navigate("product", id)}
              />
            )}
            {view === "product" &&
              (productId !== null ? (
                <ProductDetail productId={productId} onBack={() => navigate("stock")} />
              ) : (
                <ViewFallback />
              ))}
            {view === "shopping" && <ShoppingView />}
            {view === "recipes" && (
              <RecipesView onOpenRecipe={(id) => navigate("recipe", id)} initialTab={tab === "mealPlan" ? "mealPlan" : "recipes"} />
            )}
            {view === "household" && (
              <HouseholdView
                key={`${tab ?? "chores"}:${productId ?? "n"}`}
                initialTab={tab === "tasks" || tab === "batteries" || tab === "equipment" ? tab : "chores"}
                focusChoreId={tab === "chores" ? productId : null}
                focusBatteryId={tab === "batteries" ? productId : null}
              />
            )}
            {view === "calendar" && (
              <CalendarView
                onOpenEvent={(target) => {
                  switch (target.kind) {
                    case "product":
                      navigate("product", target.productId);
                      return;
                    case "recipe":
                      navigate("recipe", target.recipeId);
                      return;
                    case "mealplan":
                      navigate("recipes", undefined, "mealPlan");
                      return;
                    case "task":
                      navigate("household", undefined, "tasks");
                      return;
                    case "chore":
                      navigate("household", target.choreId, "chores");
                      return;
                    case "battery":
                      navigate("household", target.batteryId, "batteries");
                      return;
                  }
                }}
              />
            )}
            {view === "assets" && (
              <AssetView
                entityName={entity}
                recordId={productId}
                onOpenRecord={onOpenAsset}
                onBackToList={() => navigate("stock")}
              />
            )}
            {view === "recipe" &&
              (productId !== null ? (
                <RecipeDetail
                  recipeId={productId}
                  onBack={() => navigate("recipes")}
                  onOpenProduct={(id) => navigate("product", id)}
                />
              ) : (
                <ViewFallback />
              ))}
            {view === "history" && <TransactionsView onOpenProduct={(id) => navigate("product", id)} />}
            {view === "master" && <MasterDataView />}
            {view === "scanner" && (
              <ScannerView
                onOpenAsset={(entityName, recordId) => navigate("assets", recordId, undefined, entityName)}
              />
            )}
            {view === "settings" && <SettingsView />}
          </Suspense>
        </main>

        <BottomNav
          current={view}
          currentEntityName={entity}
          entities={userentities ?? []}
          onNavigate={(nextView, entityName) => navigate(nextView, undefined, undefined, entityName)}
          onOpenMore={() => setMoreOpen(true)}
        />
      </div>

      <MoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        current={view}
        entities={userentities ?? []}
        currentEntityName={entity}
        onNavigate={(nextView, entityName) => navigate(nextView, undefined, undefined, entityName)}
        onNewEntity={() => setNewEntityDialog(true)}
      />

      {newEntityDialog && (
        <UserentityDialog entity={null} onClose={() => setNewEntityDialog(false)} />
      )}

      {reportsOpen && <ReportsDialog onClose={() => setReportsOpen(false)} />}
    </div>
  );
}

export function AppShell() {
  return (
    <Suspense fallback={<ViewFallback />}>
      <AppShellInner />
    </Suspense>
  );
}
