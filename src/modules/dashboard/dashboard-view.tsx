"use client";

import {
  AlertTriangle,
  BatteryCharging,
  Boxes,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  ChefHat,
  Eye,
  House,
  LayoutGrid,
  ListTodo,
  Package,
  PackageOpen,
  Settings2,
  ShoppingCart,
  ShoppingBasket,
  Wallet,
  Wrench,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { HouseholdTab, StockStatusParam, View } from "@/components/app-shell/view-router";
import {
  useCurrency,
  useProductGroups,
  useProducts,
  useStock,
  useStockLog,
  useVolatileStock,
} from "@/modules/stock/use-stock";
import { useShoppingItems, useShoppingLists } from "@/modules/shopping/use-shopping";
import { useBatteriesCurrent, useChoresCurrent, useEquipment, useTasks } from "@/modules/household/use-household";
import { batteryCounts, choreCounts, scheduleStatus, taskCounts } from "@/modules/household/household-logic";
import { useMealPlanEntries, useRecipeFulfillments, useRecipes } from "@/modules/recipes/use-recipes";
import { joinRecipeFulfillment } from "@/modules/recipes/recipes-logic";
import { volatileCounts } from "@/lib/grocy";
import { settingNumber, useDecimalPlaces, useUserSettings } from "@/modules/settings/use-user-settings";
import { useCanHousehold, usePermissions } from "@/modules/user/use-permissions";
import { formatPrice } from "@/lib/format";
import { dueTimeline, stockValueByGroups, weeklyExpenses } from "./dashboard-logic";
import { BarChart, HBarChart } from "./dashboard-charts";
import {
  DashboardSettingsDialog,
  SECTION_ORDER,
  WIDGETS,
  useDashboardPrefs,
  type WidgetDef,
  type WidgetSize,
} from "./dashboard-settings";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Dashboard (iteration #13): the ONE place with system indicators. Widgets
 * come in exactly two sizes — small (1×1) and wide (2×1) — on a strict ruler
 * (every card is the same height); sections group them so the page reads as
 * chapters, not porridge, and each section's widget count is a multiple of
 * the grid so rows never have holes (desktop 4 cols / mobile 2 cols).
 * Three CSS bar charts (expenses per week, due timeline, value by group) add
 * the "interesting" without a chart dependency. Stock indicators navigate
 * with a pre-applied filter (?status=). Visibility is configured in the
 * settings dialog and persisted locally (per device).
 */

export type DashboardTarget =
  | { kind: "view"; view: View }
  | { kind: "householdTab"; tab: HouseholdTab }
  | { kind: "stockStatus"; status: StockStatusParam }
  | { kind: "mealPlan" };

// ── card primitives: strict ruler — same height everywhere ─────────────────

function WidgetCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  onClick,
  span,
  children,
  loading,
}: {
  label: string;
  value?: string;
  sub?: string;
  icon: typeof Wallet;
  tone?: "default" | "warning" | "destructive" | "success";
  onClick: () => void;
  span: WidgetSize;
  children?: React.ReactNode;
  loading?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        // Adaptive height (iteration #16, audit C1): min-h instead of a fixed
        // h-32 so two-line labels grow the card instead of being cut with an
        // ellipsis; grid rows keep equal heights within a row.
        "group flex min-h-32 w-full flex-col justify-between gap-2 rounded-xl border bg-card p-4 text-left transition-colors",
        "hover:border-ring/40 hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        span === "wide" && "col-span-2",
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            tone === "default" && "bg-primary/10 text-primary",
            tone === "success" && "bg-success/10 text-success",
            tone === "warning" && "bg-warning/15 text-warning",
            tone === "destructive" && "bg-destructive/10 text-destructive",
          )}
          aria-hidden
        >
          <Icon className="size-4" />
        </span>
        <span className="break-words text-right text-xs font-medium leading-snug line-clamp-2 text-muted-foreground group-hover:text-foreground">{label}</span>
      </span>
      {children ?? (
        <span className="flex min-w-0 flex-col gap-0.5">
          <span
            className={cn(
              "truncate text-2xl font-semibold leading-none tabular-nums",
              tone === "warning" && "text-warning",
              tone === "destructive" && "text-destructive",
              tone === "success" && "text-success",
            )}
          >
            {loading ? <Skeleton className="h-7 w-14" /> : (value ?? "—")}
          </span>
          {sub !== undefined && !loading && (
            <span className="break-words text-[11px] leading-snug line-clamp-2 text-muted-foreground">{sub}</span>
          )}
        </span>
      )}
    </button>
  );
}

/** Wide-widget inline list row (meal plan / today). */
function WidgetRow({ icon: Icon, text, strong }: { icon: typeof Wallet; text: string; strong?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className={cn("truncate", strong ? "font-medium" : "text-muted-foreground")}>{text}</span>
    </span>
  );
}

// ── the view ───────────────────────────────────────────────────────────────

export function DashboardView({ onNavigate }: { onNavigate: (target: DashboardTarget) => void }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const { hidden, toggle, showAll } = useDashboardPrefs();
  const [settingsOpen, setSettingsOpen] = useState(false);

  const currency = useCurrency();
  const { data: userSettings } = useUserSettings();
  const decimals = useDecimalPlaces();
  const dueSoonDays = Math.max(0, settingNumber(userSettings, "stock_due_soon_days", 5));
  const choresDueSoonDays = Math.max(0, settingNumber(userSettings, "chores_due_soon_days", 5));
  const batteriesDueSoonDays = Math.max(0, settingNumber(userSettings, "batteries_due_soon_days", 5));

  const canStock = can("STOCK");
  const canShopping = can("SHOPPINGLIST");
  const canRecipes = can("RECIPES");

  const { data: stock, isLoading: stockLoading } = useStock();
  const { data: volatile, isLoading: volatileLoading } = useVolatileStock();
  const { data: stockLog, isLoading: logLoading } = useStockLog();
  const { data: groups } = useProductGroups();
  const { data: shoppingLists } = useShoppingLists();
  const { data: shoppingItems } = useShoppingItems();
  const { data: chores } = useChoresCurrent();
  const { data: tasks } = useTasks();
  const { data: batteries } = useBatteriesCurrent();
  const { data: equipment } = useEquipment();
  const { data: recipes } = useRecipes();
  const { data: fulfillments } = useRecipeFulfillments();
  const { data: mealPlan } = useMealPlanEntries();
  const { data: products } = useProducts();

  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => {
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }, [now]);

  // ── aggregations ─────────────────────────────────────────────────────────
  const stockValue = useMemo(() => (stock ?? []).reduce((sum, item) => sum + (item.value ?? 0), 0), [stock]);
  const vc = volatile !== undefined ? volatileCounts(volatile) : null;
  const openedProducts = useMemo(() => (stock ?? []).filter((item) => item.amount_opened > 0).length, [stock]);
  const shoppingOpen = useMemo(() => (shoppingItems ?? []).filter((item) => !item.done).length, [shoppingItems]);
  const choresCount = chores !== undefined ? choreCounts(chores, now, choresDueSoonDays) : null;
  const choresSoon = useMemo(
    () => (chores ?? []).filter((row) => scheduleStatus(row.next_estimated_execution_time, now, choresDueSoonDays) === "dueSoon").length,
    [chores, now, choresDueSoonDays],
  );
  const tasksCount = tasks !== undefined ? taskCounts(tasks, now) : null;
  const tasksOpenCount = useMemo(() => (tasks ?? []).filter((task) => !task.done).length, [tasks]);
  const batteriesCount = batteries !== undefined ? batteryCounts(batteries, now, batteriesDueSoonDays) : null;
  const joinedRecipes = useMemo(() => joinRecipeFulfillment(recipes ?? [], fulfillments ?? []), [recipes, fulfillments]);
  const cookable = useMemo(() => joinedRecipes.filter(({ fulfillment }) => fulfillment?.need_fulfilled === true).length, [joinedRecipes]);
  const afterPurchase = useMemo(
    () =>
      joinedRecipes.filter(
        ({ fulfillment }) => fulfillment !== undefined && !fulfillment.need_fulfilled && fulfillment.need_fulfilled_with_shopping_list,
      ).length,
    [joinedRecipes],
  );

  const expenses = useMemo(() => weeklyExpenses(stockLog ?? [], now), [stockLog, now]);
  const expensesTotal = useMemo(() => expenses.reduce((sum, week) => sum + week.total, 0), [expenses]);
  const dueDays = useMemo(() => dueTimeline(stock ?? [], now), [stock, now]);
  const dueTotal = useMemo(() => dueDays.reduce((sum, day) => sum + day.count, 0), [dueDays]);
  const groupValues = useMemo(() => stockValueByGroups(stock ?? [], groups ?? []), [stock, groups]);

  const mealPlanToday = useMemo(() => (mealPlan ?? []).filter((entry) => entry.day === todayIso), [mealPlan, todayIso]);
  const mealPlanTitles = useMemo(() => {
    const recipeNames = new Map((recipes ?? []).map((recipe) => [recipe.id, recipe.name]));
    const productNames = new Map((products ?? []).map((product) => [product.id, product.name]));
    return mealPlanToday.map((entry) => {
      if (entry.type === "recipe" && entry.recipe_id !== null) {
        return recipeNames.get(entry.recipe_id) ?? t("mealPlanEmptyTitle");
      }
      if (entry.type === "note" && entry.note !== null) return entry.note;
      if (entry.type === "product" && entry.product_id !== null) {
        return productNames.get(entry.product_id) ?? t("mealPlanEmptyTitle");
      }
      return t("mealPlanEmptyTitle");
    });
  }, [mealPlanToday, recipes, products, t]);

  const purchases = useMemo(
    () =>
      (shoppingLists ?? []).map((list) => ({
        id: list.id,
        name: list.name,
        open: (shoppingItems ?? []).filter((item) => item.shopping_list_id === list.id && !item.done).length,
      })),
    [shoppingLists, shoppingItems],
  );

  const todayEvents = useMemo(() => {
    const events: { icon: typeof Wallet; text: string }[] = [];
    for (const row of chores ?? []) {
      if (scheduleStatus(row.next_estimated_execution_time, now, choresDueSoonDays) === "dueToday") {
        events.push({ icon: House, text: row.chore_name });
      }
    }
    for (const task of tasks ?? []) {
      if (task.done) continue;
      if (task.due_date !== null && task.due_date === todayIso) {
        events.push({ icon: ListTodo, text: task.name });
      }
    }
    for (const row of batteries ?? []) {
      if (scheduleStatus(row.next_estimated_charge_time, now, batteriesDueSoonDays) === "dueToday") {
        events.push({ icon: BatteryCharging, text: row.battery.name });
      }
    }
    return events;
  }, [chores, tasks, batteries, now, todayIso, choresDueSoonDays, batteriesDueSoonDays]);

  const sections = SECTION_ORDER.map(({ group, labelKey }) => ({
    group,
    labelKey,
    widgets: WIDGETS.filter((widget) => widget.group === group && !hidden.has(widget.id)),
  })).filter((section) => {
    if (section.group === "stock" && !canStock) return false;
    if (section.group === "shopping" && !canShopping) return false;
    if (section.group === "recipes" && !canRecipes) return false;
    if (section.group === "household" && !canHousehold) return false;
    return section.widgets.length > 0;
  });

  const price = (value: number): string => formatPrice(value, currency, locale, decimals.prices);

  const render = (widget: WidgetDef): React.ReactNode => {
    switch (widget.id) {
      case "stockValue":
        return (
          <WidgetCard
            label={t("stockValue")}
            value={price(stockValue)}
            sub={t("stockValueSub", { count: stock?.length ?? 0 })}
            icon={Wallet}
            loading={stockLoading}
            onClick={() => onNavigate({ kind: "view", view: "stock" })}
            span="sm"
          />
        );
      case "stockProducts":
        return (
          <WidgetCard
            label={t("stockProducts")}
            value={String(stock?.length ?? 0)}
            sub={t("stockProductsSub", { count: groups?.length ?? 0 })}
            icon={Package}
            loading={stockLoading}
            onClick={() => onNavigate({ kind: "view", view: "stock" })}
            span="sm"
          />
        );
      case "stockDue":
        return (
          <WidgetCard
            label={t("stockDue")}
            value={String(vc?.due ?? 0)}
            sub={t("stockDueSub", { days: dueSoonDays })}
            icon={CalendarClock}
            tone={(vc?.due ?? 0) > 0 ? "warning" : "default"}
            loading={volatileLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "due_soon" })}
            span="sm"
          />
        );
      case "stockOverdue":
        return (
          <WidgetCard
            label={t("stockOverdue")}
            value={String(vc?.overdue ?? 0)}
            sub={t("stockOverdueSub", { count: vc?.expired ?? 0 })}
            icon={AlertTriangle}
            tone={(vc?.overdue ?? 0) > 0 ? "destructive" : "default"}
            loading={volatileLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "overdue" })}
            span="sm"
          />
        );
      case "stockBelowMin":
        return (
          <WidgetCard
            label={t("stockBelowMin")}
            value={String(vc?.missing ?? 0)}
            sub={t("stockBelowMinSub")}
            icon={Boxes}
            tone={(vc?.missing ?? 0) > 0 ? "warning" : "default"}
            loading={volatileLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "below_min" })}
            span="sm"
          />
        );
      case "stockOpened":
        return (
          <WidgetCard
            label={t("stockOpened")}
            value={String(openedProducts)}
            icon={PackageOpen}
            loading={stockLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "opened" })}
            span="sm"
          />
        );
      case "dueChart":
        return (
          <WidgetCard label={t("dueChart", { days: 14 })} icon={CalendarClock} onClick={() => onNavigate({ kind: "stockStatus", status: "due_soon" })} span="wide" loading={stockLoading}>
            <span className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
                <span>{t("dueChartSub", { days: 14 })}</span>
                <span className="shrink-0 font-medium tabular-nums">{dueTotal}</span>
              </span>
              <BarChart
                ariaLabel={`${t("dueChart", { days: 14 })}: ${dueTotal}`}
                data={dueDays.map((day) => ({
                  key: day.day,
                  label: day.day.slice(8),
                  value: day.count,
                  displayValue: String(day.count),
                  emphasize: day.isToday,
                }))}
              />
            </span>
          </WidgetCard>
        );
      case "expensesChart":
        return (
          <WidgetCard label={t("expensesChart", { weeks: 8 })} icon={ShoppingCart} onClick={() => onNavigate({ kind: "view", view: "history" })} span="wide" loading={logLoading}>
            <span className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1">
              <span className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
                <span>{t("expensesChartSub", { weeks: 8 })}</span>
                <span className="shrink-0 font-medium tabular-nums">{price(expensesTotal)}</span>
              </span>
              <BarChart
                ariaLabel={`${t("expensesChart", { weeks: 8 })}: ${price(expensesTotal)}`}
                data={expenses.map((week) => ({
                  key: week.weekStart,
                  label: week.label,
                  value: week.total,
                  displayValue: price(week.total),
                }))}
              />
            </span>
          </WidgetCard>
        );
      case "groupsChart":
        return (
          <WidgetCard label={t("groupsChart", { count: 5 })} icon={Boxes} onClick={() => onNavigate({ kind: "view", view: "master" })} span="wide" loading={stockLoading}>
            <span className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1">
              <span className="text-[11px] text-muted-foreground">{t("groupsChartSub", { count: 5 })}</span>
              <HBarChart
                ariaLabel={`${t("groupsChart", { count: 5 })}`}
                data={groupValues.map((row) => ({ name: row.name, value: row.value, displayValue: price(row.value) }))}
              />
            </span>
          </WidgetCard>
        );
      case "shoppingOpen":
        return (
          <WidgetCard
            label={t("shoppingOpen")}
            value={String(shoppingOpen)}
            sub={t("shoppingOpenSub", { count: shoppingLists?.length ?? 0 })}
            icon={ShoppingBasket}
            loading={shoppingItems === undefined}
            onClick={() => onNavigate({ kind: "view", view: "shopping" })}
            span="sm"
          />
        );
      case "recipesAfterPurchase":
        return (
          <WidgetCard
            label={t("afterPurchase")}
            value={String(afterPurchase)}
            icon={ShoppingCart}
            tone={afterPurchase > 0 ? "success" : "default"}
            loading={fulfillments === undefined}
            onClick={() => onNavigate({ kind: "view", view: "recipes" })}
            span="sm"
          />
        );
      case "purchases":
        return (
          <WidgetCard
            label={t("purchases")}
            icon={ShoppingBasket}
            onClick={() => onNavigate({ kind: "view", view: "shopping" })}
            span="wide"
            loading={shoppingLists === undefined}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              {purchases.length === 0 ? (
                <WidgetRow icon={ShoppingBasket} text={t("purchasesEmpty")} />
              ) : (
                purchases.slice(0, 3).map((purchase) => (
                  <span
                    key={purchase.id}
                    className="inline-flex max-w-44 items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs font-medium"
                  >
                    <span className="truncate">{purchase.name}</span>
                    <span className="shrink-0 rounded-full bg-primary/10 px-1.5 text-[11px] tabular-nums text-primary">
                      {purchase.open}
                    </span>
                  </span>
                ))
              )}
              {purchases.length > 3 && <span className="text-xs text-muted-foreground">{t("purchasesMore", { count: purchases.length - 3 })}</span>}
            </span>
          </WidgetCard>
        );
      case "choresOverdue":
        return (
          <WidgetCard
            label={t("choresOverdue")}
            value={String(choresCount?.overdue ?? 0)}
            sub={t("choresOverdueSub", { count: choresCount?.total ?? 0 })}
            icon={AlertTriangle}
            tone={(choresCount?.overdue ?? 0) > 0 ? "destructive" : "default"}
            loading={chores === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "chores" })}
            span="sm"
          />
        );
      case "choresToday":
        return (
          <WidgetCard
            label={t("choresToday")}
            value={String(choresCount?.dueToday ?? 0)}
            sub={t("choresTodaySub", { count: choresSoon })}
            icon={House}
            tone={(choresCount?.dueToday ?? 0) > 0 ? "warning" : "default"}
            loading={chores === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "chores" })}
            span="sm"
          />
        );
      case "tasksOpen":
        return (
          <WidgetCard
            label={t("tasksOpen")}
            value={String(tasksOpenCount)}
            sub={t("tasksOpenSub", { count: tasksCount?.overdue ?? 0 })}
            icon={ListTodo}
            loading={tasks === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "tasks" })}
            span="sm"
          />
        );
      case "tasksOverdue":
        return (
          <WidgetCard
            label={t("tasksOverdue")}
            value={String(tasksCount?.overdue ?? 0)}
            icon={AlertTriangle}
            tone={(tasksCount?.overdue ?? 0) > 0 ? "destructive" : "default"}
            loading={tasks === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "tasks" })}
            span="sm"
          />
        );
      case "batteriesDue":
        return (
          <WidgetCard
            label={t("batteriesDue")}
            value={String((batteriesCount?.overdue ?? 0) + (batteriesCount?.dueToday ?? 0))}
            sub={t("batteriesDueSub", { count: batteriesCount?.total ?? 0 })}
            icon={BatteryCharging}
            tone={(batteriesCount?.overdue ?? 0) + (batteriesCount?.dueToday ?? 0) > 0 ? "warning" : "default"}
            loading={batteries === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "batteries" })}
            span="sm"
          />
        );
      case "equipmentTotal":
        return (
          <WidgetCard
            label={t("equipmentTotal")}
            value={String(equipment?.length ?? 0)}
            icon={Wrench}
            loading={equipment === undefined}
            onClick={() => onNavigate({ kind: "householdTab", tab: "equipment" })}
            span="sm"
          />
        );
      case "calendarToday":
        return (
          <WidgetCard
            label={t("calendarToday")}
            icon={CalendarDays}
            onClick={() => onNavigate({ kind: "view", view: "calendar" })}
            span="wide"
          >
            <span className="flex min-w-0 flex-col gap-1">
              {todayEvents.length === 0 ? (
                <WidgetRow icon={CalendarDays} text={t("calendarEmpty")} />
              ) : (
                todayEvents.slice(0, 2).map((event, index) => (
                  <WidgetRow key={index} icon={event.icon} text={event.text} strong />
                ))
              )}
              {todayEvents.length > 2 && (
                <span className="text-xs text-muted-foreground">{t("calendarMoreEvents", { count: todayEvents.length - 2 })}</span>
              )}
            </span>
          </WidgetCard>
        );
      case "recipesCookable":
        return (
          <WidgetCard
            label={t("recipesCookable")}
            value={String(cookable)}
            sub={t("recipesCookableSub", { count: joinedRecipes.length })}
            icon={ChefHat}
            tone={cookable > 0 ? "success" : "default"}
            loading={recipes === undefined}
            onClick={() => onNavigate({ kind: "view", view: "recipes" })}
            span="sm"
          />
        );
      case "recipesTotal":
        return (
          <WidgetCard
            label={t("recipesTotal")}
            value={String(joinedRecipes.length)}
            icon={ChefHat}
            loading={recipes === undefined}
            onClick={() => onNavigate({ kind: "view", view: "recipes" })}
            span="sm"
          />
        );
      case "mealPlanToday":
        return (
          <WidgetCard
            label={t("mealPlanToday")}
            icon={ChefHat}
            onClick={() => onNavigate({ kind: "mealPlan" })}
            span="wide"
          >
            <span className="flex min-w-0 flex-col gap-1">
              {mealPlanTitles.length === 0 ? (
                <WidgetRow icon={CalendarDays} text={t("mealPlanEmpty")} />
              ) : (
                mealPlanTitles.slice(0, 2).map((title, index) => (
                  <WidgetRow key={index} icon={CheckCircle2} text={title} strong />
                ))
              )}
              {mealPlanTitles.length > 2 && (
                <span className="text-xs text-muted-foreground">{t("mealPlanMore", { count: mealPlanTitles.length - 2 })}</span>
              )}
            </span>
          </WidgetCard>
        );
    }
  };

  const anyVisible = WIDGETS.some(
    (widget) =>
      !hidden.has(widget.id) &&
      ((widget.group === "stock" && canStock) ||
        (widget.group === "shopping" && canShopping) ||
        (widget.group === "recipes" && canRecipes) ||
        (widget.group === "household" && canHousehold)),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" role="status">
          {t("subtitle")}
        </p>
        <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
          <Settings2 className="size-4" aria-hidden />
          {t("settings")}
        </Button>
      </div>

      {!anyVisible ? (
        <div className="space-y-3 rounded-xl border border-dashed py-12 text-center">
          <LayoutGrid className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">{t("allHidden")}</p>
          <Button size="sm" variant="outline" onClick={showAll}>
            <Eye className="size-4" aria-hidden />
            {t("showAll")}
          </Button>
        </div>
      ) : (
        sections.map(({ group, labelKey, widgets }) => (
          <section key={group} aria-label={t(labelKey)} className="space-y-2">
            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              {t(labelKey)}
            </h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {widgets.map((widget) => (
                <div key={widget.id} className="contents">
                  {render(widget)}
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {settingsOpen && (
        <DashboardSettingsDialog hidden={hidden} toggle={toggle} showAll={showAll} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
