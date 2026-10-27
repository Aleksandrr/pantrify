"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, useMemo, useRef, useState } from "react";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { navigateQrTarget } from "@/lib/qr-deeplink";
import { useViewRouter } from "./view-router";
import { useSwipeNavigation } from "./use-swipe-navigation";
import { SidebarNav, useSidebarRail } from "./app-sidebar";
import { BottomNav, MoreSheet } from "./app-bottom-nav";
import {
  AssetView,
  CalendarView,
  DashboardView,
  HouseholdView,
  MasterDataView,
  ProductDetail,
  RecipeDetail,
  RecipesView,
  ScannerView,
  SettingsView,
  ShoppingView,
  StockOverview,
  TransactionsView,
  ViewFallback,
} from "./lazy-views";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/illustrations/illustrations";
import { QueueSyncController } from "@/modules/offline/queue-sync-controller";
import { useOfflineQueue } from "@/modules/offline/use-offline-queue";
import { SwRegister } from "@/components/pwa/sw-register";
import { UserMenuButton } from "@/modules/user/user-menu";
import { useUserentities } from "@/modules/master-data/use-custom-data";
import { UserentityDialog } from "@/modules/assets/asset-dialogs";
import { ReportsDialog } from "@/modules/reports/reports-dialog";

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
  const { view, productId, tab, entity, stockStatus, historyStore, historyType, navigate } = useViewRouter();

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
      // Iteration #39: a store element of the expenses widget opens the
      // journal with the store filter AND the purchase type pre-applied —
      // «список покупок этого магазина».
      case "historyStore":
        navigate("history", undefined, undefined, undefined, undefined, { store: target.store, type: "purchase" });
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
                focusTaskId={tab === "tasks" ? productId : null}
                focusEquipmentId={tab === "equipment" ? productId : null}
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
            {view === "history" && (
              <TransactionsView
                key={`history:${historyStore ?? "all"}:${historyType ?? "all"}`}
                initialStore={historyStore}
                initialType={historyType}
                onOpenProduct={(id) => navigate("product", id)}
              />
            )}
            {view === "master" && <MasterDataView />}
            {view === "scanner" && (
              <ScannerView
                onOpenTarget={(target) => {
                  // QR labels (plans/020 + #50): one place maps a parsed target
                  // onto the view-router — the same deep links a phone browser
                  // follows when the code is scanned OUTSIDE the app.
                  const route = navigateQrTarget(target);
                  navigate(route.view, route.id, route.tab, route.entity);
                }}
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
