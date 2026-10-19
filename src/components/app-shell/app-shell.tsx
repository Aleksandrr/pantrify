"use client";

import { BookOpen, ChefHat, History, House, Package, PanelLeftClose, PanelLeftOpen, ScanBarcode, Settings2, ShoppingBasket } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, lazy, useSyncExternalStore } from "react";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { useViewRouter, type View } from "./view-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SwRegister } from "@/components/pwa/sw-register";
import { BrandMark } from "@/components/illustrations/illustrations";
import { QueueSyncController } from "@/modules/offline/queue-sync-controller";
import { useOfflineQueue } from "@/modules/offline/use-offline-queue";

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
}

const NAV_ITEMS: NavItem[] = [
  { view: "stock", icon: Package },
  { view: "shopping", icon: ShoppingBasket },
  { view: "recipes", icon: ChefHat },
  { view: "household", icon: House },
  { view: "history", icon: History },
  { view: "master", icon: BookOpen },
  { view: "settings", icon: Settings2 },
];

/** Bottom-bar tabs (mobile): settings moves to the header gear (Instagram pattern). */
const TAB_ITEMS: NavItem[] = [
  { view: "stock", icon: Package },
  { view: "shopping", icon: ShoppingBasket },
  { view: "recipes", icon: ChefHat },
  { view: "household", icon: House },
  { view: "history", icon: History },
  { view: "master", icon: BookOpen },
];

function navKey(
  view: View,
): "stock" | "shopping" | "recipes" | "household" | "transactions" | "master" | "scanner" | "settings" {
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
}: {
  current: View;
  rail: boolean;
  onNavigate: (view: View) => void;
}) {
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("stock")} className="flex flex-1 flex-col gap-1 px-3 py-4">
        {NAV_ITEMS.map(({ view, icon: Icon }) => (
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

function BottomNav({ current, onNavigate }: { current: View; onNavigate: (view: View) => void }) {
  const t = useTranslations("nav");
  return (
    <nav
      aria-label={t("stock")}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="grid grid-cols-7 items-end px-1.5">
        {TAB_ITEMS.slice(0, 2).map(({ view, icon: Icon }) => (
          <BottomTab key={view} view={view} icon={Icon} label={t(navKey(view))} active={current === view} onNavigate={onNavigate} />
        ))}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => onNavigate("scanner")}
            aria-current={current === "scanner" ? "page" : undefined}
            aria-label={t("scanner")}
            className={cn(
              "-mt-5 flex size-14 items-center justify-center rounded-full shadow-lg transition-transform",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-95",
              current === "scanner" ? "ring-2 ring-primary ring-offset-2 ring-offset-background" : "hover:scale-105",
              "bg-primary text-primary-foreground",
            )}
          >
            <ScanBarcode className="size-6" aria-hidden />
          </button>
        </div>
        {TAB_ITEMS.slice(2).map(({ view, icon: Icon }) => (
          <BottomTab key={view} view={view} icon={Icon} label={t(navKey(view))} active={current === view} onNavigate={onNavigate} />
        ))}
      </div>
    </nav>
  );
}

function BottomTab({
  view,
  icon: Icon,
  label,
  active,
  onNavigate,
}: {
  view: View;
  icon: typeof Package;
  label: string;
  active: boolean;
  onNavigate: (view: View) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(view)}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-2 text-[11px] font-medium",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        active ? "text-primary" : "text-muted-foreground",
      )}
    >
      <Icon className="size-5" aria-hidden />
      <span className="w-full truncate text-center">{label}</span>
    </button>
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
  const tMaster = useTranslations("masterData");
  const tScanner = useTranslations("scanner");
  const tSettings = useTranslations("settings");
  const { view, productId, tab, navigate } = useViewRouter();

  // Collapsible sidebar (desktop): 256px <-> 56px icon rail (docs/project/design.md §4).
  const [rail, toggleSidebar] = useSidebarRail();

  const title =
    view === "stock"
      ? tStock("title")
      : view === "product"
        ? tProduct("title")
        : view === "shopping"
          ? tShopping("title")
          : view === "recipes" || view === "recipe"
            ? tRecipes("title")
            : view === "household"
              ? tHousehold("title")
              : view === "history"
                ? tTransactions("title")
                : view === "master"
                  ? tMaster("title")
                  : view === "scanner"
                    ? tScanner("title")
                    : tSettings("title");

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <SwRegister />
      <QueueSyncController />
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex",
          rail ? "w-14" : "w-64",
        )}
      >
        <div className={cn("flex items-center py-5", rail ? "justify-center px-2" : "gap-2.5 px-5")}>
          <BrandMark className={cn("shrink-0 rounded-xl text-primary", rail ? "size-9" : "size-9")} />
          {!rail && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-bold">{t("app.name")}</p>
              <p className="truncate text-xs text-muted-foreground">{t("app.tagline")}</p>
            </div>
          )}
        </div>
        <SidebarNav current={view} rail={rail} onNavigate={navigate} />
        <div
          className={cn(
            "border-t border-sidebar-border py-3",
            rail ? "flex justify-center px-2" : "flex items-center justify-end px-4",
          )}
        >
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={rail ? tCommon("expandSidebar") : tCommon("collapseSidebar")}
            title={undefined}
            className={cn(
              "flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors",
              "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            )}
          >
            {rail ? <PanelLeftOpen className="size-4.5" aria-hidden /> : <PanelLeftClose className="size-4.5" aria-hidden />}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <OfflineBanner />
          <div className="flex h-14 items-center gap-2 px-4 lg:gap-3 lg:px-6">
            <BrandMark className="size-8 rounded-lg text-primary lg:hidden" />
            <h1 className="min-w-0 flex-1 truncate text-base font-semibold lg:text-lg">{title}</h1>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 lg:hidden"
              onClick={() => navigate("settings")}
              aria-label={tSettings("title")}
            >
              <Settings2 className="size-5" aria-hidden />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-4 lg:px-8 lg:pb-10" id="main">
          <Suspense fallback={<ViewFallback />}>
            {view === "stock" && <StockOverview onOpenProduct={(id) => navigate("product", id)} />}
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
                onOpenProduct={(id) => navigate("product", id)}
                onOpenRecipe={(id) => navigate("recipe", id)}
                onOpenMealPlan={() => navigate("recipes", undefined, "mealPlan")}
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
            {view === "scanner" && <ScannerView />}
            {view === "settings" && <SettingsView />}
          </Suspense>
        </main>

        <BottomNav current={view} onNavigate={navigate} />
      </div>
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
