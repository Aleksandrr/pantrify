"use client";

import { History, Package, ScanBarcode, Settings2, ShoppingBasket, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense, lazy } from "react";
import { useConnectionStatus } from "@/modules/connection/use-connection";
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
const TransactionsView = lazy(() =>
  import("@/modules/stock/transactions-view").then((m) => ({ default: m.TransactionsView })),
);
const ScannerView = lazy(() =>
  import("@/modules/scanner/scanner-view").then((m) => ({ default: m.ScannerView })),
);
const SettingsView = lazy(() =>
  import("@/modules/settings/settings-view").then((m) => ({ default: m.SettingsView })),
);
const ConnectionView = lazy(() =>
  import("@/modules/connection/connection-view").then((m) => ({ default: m.ConnectionView })),
);

interface NavItem {
  view: View;
  icon: typeof Package;
}

const NAV_ITEMS: NavItem[] = [
  { view: "stock", icon: Package },
  { view: "shopping", icon: ShoppingBasket },
  { view: "history", icon: History },
  { view: "settings", icon: Settings2 },
];

function navKey(
  view: View,
): "stock" | "shopping" | "transactions" | "scanner" | "settings" | "connection" {
  switch (view) {
    case "history":
      return "transactions";
    case "product":
      return "stock";
    default:
      return view;
  }
}

function ConnectionChip() {
  const t = useTranslations("connection");
  const { data } = useConnectionStatus();
  const { navigate } = useViewRouter();
  const connected = data?.connected ?? false;
  const Icon = connected ? Wifi : WifiOff;
  return (
    <button
      type="button"
      onClick={() => navigate("connection")}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        connected
          ? "border-primary/30 bg-primary/10 text-primary"
          : "border-destructive/40 bg-destructive/10 text-destructive",
      )}
      title={connected ? (data?.baseUrl ?? "") : t("notConnected")}
    >
      <Icon className="size-3.5" aria-hidden />
      <span className="max-w-32 truncate sm:max-w-48">
        {connected ? (data?.baseUrl ?? "").replace(/^https?:\/\//, "") : t("notConnected")}
      </span>
    </button>
  );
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

function SidebarNav({ current, onNavigate }: { current: View; onNavigate: (view: View) => void }) {
  const t = useTranslations("nav");
  return (
    <nav aria-label={t("stock")} className="flex flex-1 flex-col gap-1 px-3 py-4">
      {NAV_ITEMS.map(({ view, icon: Icon }) => (
        <button
          key={view}
          type="button"
          onClick={() => onNavigate(view)}
          aria-current={current === view ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
            current === view
              ? "bg-sidebar-accent text-sidebar-accent-foreground"
              : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
          )}
        >
          <Icon className="size-4.5" aria-hidden />
          {t(navKey(view))}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onNavigate("scanner")}
        aria-current={current === "scanner" ? "page" : undefined}
        className={cn(
          "mt-2 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
          current === "scanner"
            ? "bg-primary text-primary-foreground"
            : "text-primary hover:bg-primary/10",
        )}
      >
        <ScanBarcode className="size-4.5" aria-hidden />
        {t("scanner")}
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
      <div className="grid grid-cols-5 items-end px-2">
        {NAV_ITEMS.slice(0, 2).map(({ view, icon: Icon }) => (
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
              current === "scanner" ? "bg-primary text-primary-foreground" : "bg-primary text-primary-foreground hover:scale-105",
            )}
          >
            <ScanBarcode className="size-6" aria-hidden />
          </button>
        </div>
        <BottomTab view={"history"} icon={History} label={t("transactions")} active={current === "history"} onNavigate={onNavigate} />
        <BottomTab view={"settings"} icon={Settings2} label={t("settings")} active={current === "settings"} onNavigate={onNavigate} />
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
  const tStock = useTranslations("stock");
  const tProduct = useTranslations("product");
  const tShopping = useTranslations("shopping");
  const tTransactions = useTranslations("transactions");
  const tScanner = useTranslations("scanner");
  const tSettings = useTranslations("settings");
  const tConnection = useTranslations("connection");
  const { view, productId, navigate } = useViewRouter();

  const title =
    view === "stock"
      ? tStock("title")
      : view === "product"
        ? tProduct("title")
        : view === "shopping"
          ? tShopping("title")
          : view === "history"
            ? tTransactions("title")
            : view === "scanner"
              ? tScanner("title")
              : view === "settings"
                ? tSettings("title")
                : tConnection("title");

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      <SwRegister />
      <QueueSyncController />
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <BrandMark className="size-9 rounded-xl" />
          <div className="leading-tight">
            <p className="text-sm font-bold">{t("app.name")}</p>
            <p className="text-xs text-muted-foreground">{t("app.tagline")}</p>
          </div>
        </div>
        <SidebarNav current={view} onNavigate={navigate} />
        <div className="border-t px-5 py-3">
          <ConnectionChip />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <OfflineBanner />
          <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
            <BrandMark className="size-8 rounded-lg lg:hidden" />
            <h1 className="min-w-0 flex-1 truncate text-base font-semibold lg:text-lg">{title}</h1>
            <div className="hidden lg:block">
              <ConnectionChip />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => navigate("connection")}
              aria-label={t("connection.title")}
            >
              <Wifi className="size-5" aria-hidden />
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-4 lg:px-6 lg:pb-10" id="main">
          <Suspense fallback={<ViewFallback />}>
            {view === "stock" && <StockOverview onOpenProduct={(id) => navigate("product", id)} />}
            {view === "product" &&
              (productId !== null ? (
                <ProductDetail productId={productId} onBack={() => navigate("stock")} />
              ) : (
                <ViewFallback />
              ))}
            {view === "shopping" && <ShoppingView />}
            {view === "history" && <TransactionsView onOpenProduct={(id) => navigate("product", id)} />}
            {view === "scanner" && <ScannerView />}
            {view === "settings" && <SettingsView />}
            {view === "connection" && <ConnectionView />}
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
