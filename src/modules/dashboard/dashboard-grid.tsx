"use client";

/**
 * Сетка виджетов дашборда (разрез dashboard-view.tsx, итерация #27):
 * секции по WIDGETS/SECTION_ORDER, свитч отрисовки виджетов, пустое
 * состояние «все скрыты». Данные приходят пропсами из оркестратора.
 */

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
  ShoppingCart,
  ShoppingBasket,
  Wallet,
  Wrench,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useProductGroups, useStock } from "@/modules/stock/use-stock";
import { useShoppingItems, useShoppingLists } from "@/modules/shopping/use-shopping";
import { useBatteriesCurrent, useChoresCurrent, useEquipment, useTasks } from "@/modules/household/use-household";
import { batteryCounts, choreCounts, taskCounts } from "@/modules/household/household-logic";
import { useRecipeFulfillments, useRecipes } from "@/modules/recipes/use-recipes";
import { joinRecipeFulfillment } from "@/modules/recipes/recipes-logic";
import { volatileCounts } from "@/lib/grocy";
import { useCanHousehold, usePermissions } from "@/modules/user/use-permissions";
import { dueTimeline, stockValueByGroups, weeklyExpenses, type StoreExpense } from "./dashboard-logic";
import { BarChart, HBarChart } from "./dashboard-charts";
import { ExpenseChart } from "./expense-chart";
import { SECTION_ORDER, WIDGETS, useDashboardPrefs, type WidgetDef } from "./dashboard-settings";
import { WidgetCard, WidgetRow } from "./dashboard-cards";
import type { DashboardTarget } from "./dashboard-view";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Данные агрегаций, которые оркестратор передаёт сетке виджетов. */
export interface DashboardGridProps {
  onNavigate: (target: DashboardTarget) => void;
  price: (value: number) => string;
  stock: ReturnType<typeof useStock>["data"];
  stockLoading: boolean;
  volatileLoading: boolean;
  logLoading: boolean;
  stockValue: number;
  groups: ReturnType<typeof useProductGroups>["data"];
  vc: ReturnType<typeof volatileCounts> | null;
  dueSoonDays: number;
  openedProducts: number;
  dueDays: ReturnType<typeof dueTimeline>;
  dueTotal: number;
  expenses: ReturnType<typeof weeklyExpenses>;
  expensesTotal: number;
  /** Iteration #39: per-store breakdown + the store scope of the line chart. */
  storeExpenses: StoreExpense[];
  storeFilter: number | null;
  storeFilterName: string | null;
  onStoreFilter: (store: number | null) => void;
  groupValues: ReturnType<typeof stockValueByGroups>;
  shoppingOpen: number;
  shoppingLists: ReturnType<typeof useShoppingLists>["data"];
  shoppingItems: ReturnType<typeof useShoppingItems>["data"];
  purchases: { id: number; name: string; open: number }[];
  afterPurchase: number;
  fulfillments: ReturnType<typeof useRecipeFulfillments>["data"];
  choresCount: ReturnType<typeof choreCounts> | null;
  choresSoon: number;
  chores: ReturnType<typeof useChoresCurrent>["data"];
  tasksOpenCount: number;
  tasksCount: ReturnType<typeof taskCounts> | null;
  tasks: ReturnType<typeof useTasks>["data"];
  batteriesCount: ReturnType<typeof batteryCounts> | null;
  batteries: ReturnType<typeof useBatteriesCurrent>["data"];
  equipment: ReturnType<typeof useEquipment>["data"];
  todayEvents: { icon: typeof Wallet; text: string }[];
  joinedRecipes: ReturnType<typeof joinRecipeFulfillment>;
  cookable: number;
  recipes: ReturnType<typeof useRecipes>["data"];
  mealPlanTitles: string[];
}

export function DashboardGrid(props: DashboardGridProps) {
  const t = useTranslations("dashboard");
  const locale = useLocale();
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const { hidden, showAll } = useDashboardPrefs();
  const {
    onNavigate, price,
    stock, stockLoading, volatileLoading, logLoading, stockValue, groups, vc, dueSoonDays,
    openedProducts, dueDays, dueTotal, expenses, expensesTotal, storeExpenses, storeFilter, storeFilterName, onStoreFilter, groupValues,
    shoppingOpen, shoppingLists, shoppingItems, purchases, afterPurchase, fulfillments,
    choresCount, choresSoon, chores, tasksOpenCount, tasksCount, tasks,
    batteriesCount, batteries, equipment, todayEvents,
    joinedRecipes, cookable, recipes, mealPlanTitles,
  } = props;

  const canStock = can("STOCK");
  const canShopping = can("SHOPPINGLIST");
  const canRecipes = can("RECIPES");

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
        // Iteration #38: the expenses widget is a real SVG LINE chart
        // (line + area + hover tooltip), same ink as the price chart — the
        // CSS bars survive only in the due-timeline widget.
        // Iteration #39: the card is a container (not a button — it holds
        // interactive children): store chips scope the line chart to «все
        // или только выбранный», and each breakdown row opens the purchases
        // journal pre-filtered to that store.
        const storeRows = storeExpenses.slice(0, 5);
        const maxStoreTotal = storeExpenses[0]?.total ?? 0;
        return (
          <WidgetCard label={t("expensesChart", { weeks: 8 })} icon={ShoppingCart} span="wide" loading={logLoading}>
            <span className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-1.5">
              <span className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="min-w-0 truncate">
                  {t("expensesChartSub", { weeks: 8 })}
                  {storeFilterName !== null && ` · ${storeFilterName}`}
                </span>
                <span className="shrink-0 font-medium tabular-nums">{price(expensesTotal)}</span>
              </span>
              <ExpenseChart
                expenses={expenses}
                price={price}
                locale={locale}
                ariaLabel={`${t("expensesChart", { weeks: 8 })}: ${price(expensesTotal)}`}
              />
              {storeExpenses.length > 0 && (
                <>
                  {/* Store chips: «Все» or one store — the line chart's scope. */}
                  <span role="group" aria-label={t("storeScopeLabel")} className="flex min-w-0 flex-wrap gap-1">
                    <button
                      type="button"
                      aria-pressed={storeFilter === null}
                      onClick={() => onStoreFilter(null)}
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                        storeFilter === null
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                      )}
                    >
                      {t("storeScopeAll")}
                    </button>
                    {storeExpenses.map((row) => (
                      <button
                        key={row.storeId ?? "none"}
                        type="button"
                        aria-pressed={storeFilter === row.storeId}
                        onClick={() => onStoreFilter(storeFilter === row.storeId ? null : row.storeId)}
                        className={cn(
                          "min-w-0 max-w-32 truncate rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                          storeFilter === row.storeId
                            ? "border-primary/40 bg-primary/10 text-primary"
                            : "bg-card text-muted-foreground hover:bg-accent hover:text-foreground",
                        )}
                      >
                        {row.name}
                      </button>
                    ))}
                  </span>
                  {/* Breakdown rows: click → the purchases journal of this store.
                      No role overrides — a role="listitem" would REPLACE the
                      button's implicit role and break keyboard/AT semantics. */}
                  <span role="group" aria-label={t("storeBreakdownLabel")} className="flex min-w-0 flex-col gap-0.5">
                    {storeRows.map((row) => (
                      <button
                        key={row.storeId ?? "none"}
                        type="button"
                        className="group/row flex w-full flex-col gap-1 rounded-md px-1 py-0.5 text-left transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        aria-label={t("storeRowAria", { store: row.name, total: price(row.total) })}
                        onClick={() => onNavigate({ kind: "historyStore", store: row.storeId ?? "none" })}
                      >
                        <span className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="min-w-0 truncate font-medium">{row.name}</span>
                          <span className="shrink-0 tabular-nums text-muted-foreground group-hover/row:text-foreground">{price(row.total)}</span>
                        </span>
                        <span className="block h-1 w-full overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-primary/70"
                            style={{ width: maxStoreTotal > 0 ? `${Math.max(2, Math.round((row.total / maxStoreTotal) * 100))}%` : "0%" }}
                          />
                        </span>
                      </button>
                    ))}
                    {storeExpenses.length > storeRows.length && (
                      <span className="px-1 text-[11px] text-muted-foreground">
                        {t("storeRowsMore", { count: storeExpenses.length - storeRows.length })}
                      </span>
                    )}
                  </span>
                </>
              )}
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
    <>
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
    </>
  );
}
