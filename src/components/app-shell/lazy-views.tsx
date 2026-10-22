"use client";

import { lazy } from "react";
import { useTranslations } from "next-intl";

export const DashboardView = lazy(() =>
  import("@/modules/dashboard/dashboard-view").then((m) => ({ default: m.DashboardView })),
);
export const StockOverview = lazy(() =>
  import("@/modules/stock/stock-overview").then((m) => ({ default: m.StockOverview })),
);
export const ProductDetail = lazy(() =>
  import("@/modules/stock/product-detail").then((m) => ({ default: m.ProductDetail })),
);
export const ShoppingView = lazy(() =>
  import("@/modules/shopping/shopping-view").then((m) => ({ default: m.ShoppingView })),
);
export const RecipesView = lazy(() =>
  import("@/modules/recipes/recipes-view").then((m) => ({ default: m.RecipesView })),
);
export const RecipeDetail = lazy(() =>
  import("@/modules/recipes/recipe-detail").then((m) => ({ default: m.RecipeDetail })),
);
export const HouseholdView = lazy(() =>
  import("@/modules/household/household-view").then((m) => ({ default: m.HouseholdView })),
);
export const CalendarView = lazy(() =>
  import("@/modules/calendar/calendar-view").then((m) => ({ default: m.CalendarView })),
);
export const AssetView = lazy(() =>
  import("@/modules/assets/asset-view").then((m) => ({ default: m.AssetView })),
);
export const TransactionsView = lazy(() =>
  import("@/modules/stock/transactions-view").then((m) => ({ default: m.TransactionsView })),
);
export const MasterDataView = lazy(() =>
  import("@/modules/master-data/master-data-view").then((m) => ({ default: m.MasterDataView })),
);
export const ScannerView = lazy(() =>
  import("@/modules/scanner/scanner-view").then((m) => ({ default: m.ScannerView })),
);
export const SettingsView = lazy(() =>
  import("@/modules/settings/settings-view").then((m) => ({ default: m.SettingsView })),
);

export function ViewFallback() {
  const t = useTranslations("common");
  return (
    <div className="flex min-h-40 items-center justify-center text-sm text-muted-foreground" role="status">
      {t("loading")}
    </div>
  );
}
