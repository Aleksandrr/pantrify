"use client";

import {
  BatteryCharging,
  House,
  ListTodo,
  Settings2,
  Wallet,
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
import { useStores } from "@/modules/stock/use-stock";
import { useBatteriesCurrent, useChoresCurrent, useEquipment, useTasks } from "@/modules/household/use-household";
import { batteryCounts, choreCounts, scheduleStatus, taskCounts } from "@/modules/household/household-logic";
import { useMealPlanEntries, useRecipeFulfillments, useRecipes } from "@/modules/recipes/use-recipes";
import { joinRecipeFulfillment } from "@/modules/recipes/recipes-logic";
import { volatileCounts } from "@/lib/grocy";
import { settingNumber, useDecimalPlaces, useUserSettings } from "@/modules/settings/use-user-settings";
import { formatPrice } from "@/lib/format";
import { dueTimeline, expensesByStores, stockValueByGroups, weeklyExpenses } from "./dashboard-logic";
import {
  DashboardSettingsDialog,
  useDashboardPrefs,
} from "./dashboard-settings";
import { DashboardGrid } from "./dashboard-grid";
import { Button } from "@/components/ui/button";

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
 *
 * Итерация #27: оркестратор данных — агрегации и настройки здесь,
 * отрисовка виджетов в dashboard-grid, карточки-примитивы в dashboard-cards.
 */

export type DashboardTarget =
  | { kind: "view"; view: View }
  | { kind: "householdTab"; tab: HouseholdTab }
  | { kind: "stockStatus"; status: StockStatusParam }
  | { kind: "mealPlan" }
  /** Iteration #39: a store element of the expenses widget opens the
   *  purchases journal with this store pre-applied (null — no store). */
  | { kind: "historyStore"; store: number | "none" | null };

export function DashboardView({ onNavigate }: { onNavigate: (target: DashboardTarget) => void }) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { hidden, toggle, showAll } = useDashboardPrefs();
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Store scope of the expenses widget (iteration #39): null — all stores,
  // a shopping location id — only its purchases. The breakdown rows keep
  // showing every store; the chips switch the line chart's scope.
  const [storeFilter, setStoreFilter] = useState<number | null>(null);

  const currency = useCurrency();
  const { data: userSettings } = useUserSettings();
  const decimals = useDecimalPlaces();
  const dueSoonDays = Math.max(0, settingNumber(userSettings, "stock_due_soon_days", 5));
  const choresDueSoonDays = Math.max(0, settingNumber(userSettings, "chores_due_soon_days", 5));
  const batteriesDueSoonDays = Math.max(0, settingNumber(userSettings, "batteries_due_soon_days", 5));

  const { data: stock, isLoading: stockLoading } = useStock();
  const { data: volatile, isLoading: volatileLoading } = useVolatileStock();
  const { data: stockLog, isLoading: logLoading } = useStockLog();
  const { data: stores } = useStores();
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

  // The line chart follows the selected store; the per-store breakdown is
  // always computed from the full log (its rows navigate to the journal).
  const scopedLog = useMemo(
    () => (storeFilter === null ? (stockLog ?? []) : (stockLog ?? []).filter((entry) => entry.shopping_location_id === storeFilter)),
    [stockLog, storeFilter],
  );
  const expenses = useMemo(() => weeklyExpenses(scopedLog, now), [scopedLog, now]);
  const expensesTotal = useMemo(() => expenses.reduce((sum, week) => sum + week.total, 0), [expenses]);
  const storeExpenses = useMemo(() => expensesByStores(stockLog ?? [], stores ?? [], now), [stockLog, stores, now]);
  const storeFilterName = useMemo(
    () => (storeFilter === null ? null : (stores ?? []).find((store) => store.id === storeFilter)?.name ?? null),
    [storeFilter, stores],
  );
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

  const price = (value: number): string => formatPrice(value, currency, locale, decimals.prices);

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

      <DashboardGrid
        onNavigate={onNavigate}
        price={price}
        stock={stock}
        stockLoading={stockLoading}
        volatileLoading={volatileLoading}
        logLoading={logLoading}
        stockValue={stockValue}
        groups={groups}
        vc={vc}
        dueSoonDays={dueSoonDays}
        openedProducts={openedProducts}
        dueDays={dueDays}
        dueTotal={dueTotal}
        expenses={expenses}
        expensesTotal={expensesTotal}
        storeExpenses={storeExpenses}
        storeFilter={storeFilter}
        storeFilterName={storeFilterName}
        onStoreFilter={setStoreFilter}
        groupValues={groupValues}
        shoppingOpen={shoppingOpen}
        shoppingLists={shoppingLists}
        shoppingItems={shoppingItems}
        purchases={purchases}
        afterPurchase={afterPurchase}
        fulfillments={fulfillments}
        choresCount={choresCount}
        choresSoon={choresSoon}
        chores={chores}
        tasksOpenCount={tasksOpenCount}
        tasksCount={tasksCount}
        tasks={tasks}
        batteriesCount={batteriesCount}
        batteries={batteries}
        equipment={equipment}
        todayEvents={todayEvents}
        joinedRecipes={joinedRecipes}
        cookable={cookable}
        recipes={recipes}
        mealPlanTitles={mealPlanTitles}
      />

      {settingsOpen && (
        <DashboardSettingsDialog hidden={hidden} toggle={toggle} showAll={showAll} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}
