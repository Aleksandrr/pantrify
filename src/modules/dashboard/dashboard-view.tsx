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
  ShoppingBasket,
  Wallet,
  Wrench,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useSyncExternalStore } from "react";
import type { HouseholdTab, StockStatusParam, View } from "@/components/app-shell/view-router";
import { useCurrency, useProducts, useStock, useVolatileStock } from "@/modules/stock/use-stock";
import { useShoppingItems, useShoppingLists } from "@/modules/shopping/use-shopping";
import { useBatteriesCurrent, useChoresCurrent, useEquipment, useTasks } from "@/modules/household/use-household";
import { batteryCounts, choreCounts, scheduleStatus } from "@/modules/household/household-logic";
import { useMealPlanEntries, useRecipeFulfillments, useRecipes } from "@/modules/recipes/use-recipes";
import { joinRecipeFulfillment } from "@/modules/recipes/recipes-logic";
import { volatileCounts } from "@/lib/grocy";
import { settingNumber, useDecimalPlaces, useUserSettings } from "@/modules/settings/use-user-settings";
import { useCanHousehold, usePermissions } from "@/modules/user/use-permissions";
import { formatPrice } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Dashboard (iteration #12): every system indicator on one landing page.
 * Widgets come in exactly two sizes — small (1×1) and wide (2×1) — on a
 * strict grid; each card is clickable and drills into the module (stock
 * indicators act as filters via ?status=). Visibility is configured in a
 * settings dialog and persisted locally (per device).
 */

export type DashboardTarget =
  | { kind: "view"; view: View }
  | { kind: "householdTab"; tab: HouseholdTab }
  | { kind: "stockStatus"; status: StockStatusParam }
  | { kind: "mealPlan" };

type WidgetId =
  | "stockValue"
  | "stockProducts"
  | "stockDue"
  | "stockOverdue"
  | "stockBelowMin"
  | "stockOpened"
  | "shoppingOpen"
  | "choresOverdue"
  | "choresToday"
  | "tasksOpen"
  | "batteriesDue"
  | "equipmentTotal"
  | "recipesCookable"
  | "mealPlanToday"
  | "purchases"
  | "calendarToday";

type WidgetSize = "sm" | "wide";
type WidgetGroup = "stock" | "shopping" | "household" | "recipes" | "calendar";

interface WidgetDef {
  id: WidgetId;
  size: WidgetSize;
  group: WidgetGroup;
}

const WIDGETS: readonly WidgetDef[] = [
  { id: "stockValue", size: "sm", group: "stock" },
  { id: "stockProducts", size: "sm", group: "stock" },
  { id: "stockDue", size: "sm", group: "stock" },
  { id: "stockOverdue", size: "sm", group: "stock" },
  { id: "stockBelowMin", size: "sm", group: "stock" },
  { id: "stockOpened", size: "sm", group: "stock" },
  { id: "shoppingOpen", size: "sm", group: "shopping" },
  { id: "choresOverdue", size: "sm", group: "household" },
  { id: "choresToday", size: "sm", group: "household" },
  { id: "tasksOpen", size: "sm", group: "household" },
  { id: "batteriesDue", size: "sm", group: "household" },
  { id: "equipmentTotal", size: "sm", group: "household" },
  { id: "recipesCookable", size: "sm", group: "recipes" },
  { id: "mealPlanToday", size: "wide", group: "recipes" },
  { id: "purchases", size: "wide", group: "shopping" },
  { id: "calendarToday", size: "wide", group: "calendar" },
];

// ── widget visibility prefs (localStorage, per device) ─────────────────────

const DASH_STORAGE_KEY = "kladovaya-dashboard";
const DASH_EVENT = "kladovaya-dashboard-change";

function subscribeDash(callback: () => void): () => void {
  window.addEventListener(DASH_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(DASH_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function readHidden(): string[] {
  try {
    const raw = window.localStorage.getItem(DASH_STORAGE_KEY);
    if (raw === null) return [];
    const parsed = JSON.parse(raw) as { hidden?: unknown };
    return Array.isArray(parsed.hidden) ? parsed.hidden.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function useDashboardPrefs(): { hidden: ReadonlySet<string>; toggle: (id: WidgetId) => void; showAll: () => void } {
  const snapshot = useSyncExternalStore(subscribeDash, () => JSON.stringify(readHidden()), () => "[]");
  const hidden = useMemo(() => new Set<string>(JSON.parse(snapshot) as string[]), [snapshot]);
  const write = (next: string[]): void => {
    window.localStorage.setItem(DASH_STORAGE_KEY, JSON.stringify({ hidden: next }));
    window.dispatchEvent(new Event(DASH_EVENT));
  };
  return {
    hidden,
    toggle: (id) => {
      const next = new Set(hidden);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      write([...next]);
    },
    showAll: () => write([]),
  };
}

// ── card primitives: strict ruler — same height everywhere ─────────────────

function WidgetCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  onClick,
  span,
  children,
  loading,
}: {
  label: string;
  value?: string;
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
        "group flex h-28 w-full flex-col justify-between rounded-xl border bg-card p-4 text-left transition-colors",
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
        <span className="truncate text-xs font-medium text-muted-foreground group-hover:text-foreground">{label}</span>
      </span>
      {children ?? (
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
  const canCalendar = can("CALENDAR");
  void dueSoonDays;

  const { data: stock, isLoading: stockLoading } = useStock();
  const { data: volatile, isLoading: volatileLoading } = useVolatileStock();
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

  const stockValue = useMemo(() => (stock ?? []).reduce((sum, item) => sum + (item.value ?? 0), 0), [stock]);
  const volatileCountsValue = volatile !== undefined ? volatileCounts(volatile) : null;
  const openedProducts = useMemo(() => (stock ?? []).filter((item) => item.amount_opened > 0).length, [stock]);
  const shoppingOpen = useMemo(() => (shoppingItems ?? []).filter((item) => !item.done).length, [shoppingItems]);
  const choresCount = chores !== undefined ? choreCounts(chores, now, choresDueSoonDays) : null;
  const tasksOpenCount = useMemo(() => (tasks ?? []).filter((task) => !task.done).length, [tasks]);
  const batteriesCount = batteries !== undefined ? batteryCounts(batteries, now, batteriesDueSoonDays) : null;
  const cookable = useMemo(() => {
    const joined = joinRecipeFulfillment(recipes ?? [], fulfillments ?? []);
    return joined.filter(({ fulfillment }) => fulfillment?.need_fulfilled === true).length;
  }, [recipes, fulfillments]);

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

  const widgets: readonly WidgetDef[] = WIDGETS.filter((widget) => {
    if (hidden.has(widget.id)) return false;
    if (widget.group === "stock" && !canStock) return false;
    if (widget.group === "shopping" && !canShopping) return false;
    if (widget.group === "recipes" && !canRecipes) return false;
    if (widget.group === "calendar" && !canCalendar) return false;
    if (widget.group === "household" && !canHousehold) return false;
    return true;
  });

  const render = (widget: WidgetDef): React.ReactNode => {
    switch (widget.id) {
      case "stockValue":
        return (
          <WidgetCard
            label={t("stockValue")}
            value={formatPrice(stockValue, currency, locale, decimals.prices)}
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
            value={String(volatileCountsValue?.due ?? 0)}
            icon={CalendarClock}
            tone={(volatileCountsValue?.due ?? 0) > 0 ? "warning" : "default"}
            loading={volatileLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "due_soon" })}
            span="sm"
          />
        );
      case "stockOverdue":
        return (
          <WidgetCard
            label={t("stockOverdue")}
            value={String(volatileCountsValue?.overdue ?? 0)}
            icon={AlertTriangle}
            tone={(volatileCountsValue?.overdue ?? 0) > 0 ? "destructive" : "default"}
            loading={volatileLoading}
            onClick={() => onNavigate({ kind: "stockStatus", status: "overdue" })}
            span="sm"
          />
        );
      case "stockBelowMin":
        return (
          <WidgetCard
            label={t("stockBelowMin")}
            value={String(volatileCountsValue?.missing ?? 0)}
            icon={Boxes}
            tone={(volatileCountsValue?.missing ?? 0) > 0 ? "warning" : "default"}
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
      case "shoppingOpen":
        return (
          <WidgetCard
            label={t("shoppingOpen")}
            value={String(shoppingOpen)}
            icon={ShoppingBasket}
            loading={shoppingItems === undefined}
            onClick={() => onNavigate({ kind: "view", view: "shopping" })}
            span="sm"
          />
        );
      case "choresOverdue":
        return (
          <WidgetCard
            label={t("choresOverdue")}
            value={String(choresCount?.overdue ?? 0)}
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
            icon={ListTodo}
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
      case "recipesCookable":
        return (
          <WidgetCard
            label={t("recipesCookable")}
            value={String(cookable)}
            icon={ChefHat}
            tone={cookable > 0 ? "success" : "default"}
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
                <span className="text-xs text-muted-foreground">+{mealPlanTitles.length - 2}</span>
              )}
            </span>
          </WidgetCard>
        );
      case "purchases":
        return (
          <WidgetCard
            label={t("purchases")}
            icon={ShoppingBasket}
            onClick={() => onNavigate({ kind: "view", view: "shopping" })}
            span="wide"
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
              {purchases.length > 3 && <span className="text-xs text-muted-foreground">+{purchases.length - 3}</span>}
            </span>
          </WidgetCard>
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
              {todayEvents.length > 2 && <span className="text-xs text-muted-foreground">+{todayEvents.length - 2}</span>}
            </span>
          </WidgetCard>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground" role="status">
          {t("subtitle")}
        </p>
        <Button variant="outline" size="sm" onClick={() => setSettingsOpen(true)}>
          <Settings2 className="size-4" aria-hidden />
          {t("settings")}
        </Button>
      </div>

      {widgets.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-12 text-center">
          <LayoutGrid className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">{t("allHidden")}</p>
          <Button size="sm" variant="outline" onClick={showAll}>
            <Eye className="size-4" aria-hidden />
            {t("showAll")}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {widgets.map((widget) => (
            <div key={widget.id} className={cn("contents", widget.size === "wide" && "col-span-2")}>
              {render(widget)}
            </div>
          ))}
        </div>
      )}

      {settingsOpen && (
        <DashboardSettingsDialog hidden={hidden} toggle={toggle} showAll={showAll} onClose={() => setSettingsOpen(false)} />
      )}
    </div>
  );
}

const GROUP_LABEL: Record<WidgetGroup, "groupStock" | "groupShopping" | "groupHousehold" | "groupRecipes" | "groupCalendar"> = {
  stock: "groupStock",
  shopping: "groupShopping",
  household: "groupHousehold",
  recipes: "groupRecipes",
  calendar: "groupCalendar",
};

/** Widget visibility dialog: toggle each indicator, bring everything back. */
function DashboardSettingsDialog({
  hidden,
  toggle,
  showAll,
  onClose,
}: {
  hidden: ReadonlySet<string>;
  toggle: (id: WidgetId) => void;
  showAll: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("dashboard");
  const tCommon = useTranslations("common");
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();

  const allowed = (widget: WidgetDef): boolean => {
    if (widget.group === "stock") return can("STOCK");
    if (widget.group === "shopping") return can("SHOPPINGLIST");
    if (widget.group === "recipes") return can("RECIPES");
    if (widget.group === "calendar") return can("CALENDAR");
    return canHousehold;
  };

  const groups = (["stock", "shopping", "household", "recipes", "calendar"] as const).map((group) => ({
    group,
    widgets: WIDGETS.filter((widget) => widget.group === group && allowed(widget)),
  }));

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("settingsTitle")}</DialogTitle>
        </DialogHeader>
        <div className="max-h-[60vh] space-y-4 overflow-y-auto">
          {groups.map(({ group, widgets }) =>
            widgets.length === 0 ? null : (
              <section key={group} className="space-y-1.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(GROUP_LABEL[group])}
                </p>
                <ul className="space-y-0.5">
                  {widgets.map((widget) => (
                    <li key={widget.id}>
                      <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/50">
                        <Checkbox
                          checked={!hidden.has(widget.id)}
                          onCheckedChange={() => toggle(widget.id)}
                          aria-label={widgetTitle(widget.id, t)}
                        />
                        <span className="min-w-0 flex-1">{widgetTitle(widget.id, t)}</span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {widget.size === "wide" ? t("sizeWide") : t("sizeSmall")}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ),
          )}
        </div>
        <DialogFooter className="sm:justify-between">
          <Button type="button" variant="outline" size="sm" onClick={showAll}>
            <Eye className="size-4" aria-hidden />
            {t("showAll")}
          </Button>
          <Button type="button" onClick={onClose}>
            {tCommon("done")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function widgetTitle(id: WidgetId, t: ReturnType<typeof useTranslations>): string {
  const map: Record<WidgetId, string> = {
    stockValue: t("stockValue"),
    stockProducts: t("stockProducts"),
    stockDue: t("stockDue"),
    stockOverdue: t("stockOverdue"),
    stockBelowMin: t("stockBelowMin"),
    stockOpened: t("stockOpened"),
    shoppingOpen: t("shoppingOpen"),
    choresOverdue: t("choresOverdue"),
    choresToday: t("choresToday"),
    tasksOpen: t("tasksOpen"),
    batteriesDue: t("batteriesDue"),
    equipmentTotal: t("equipmentTotal"),
    recipesCookable: t("recipesCookable"),
    mealPlanToday: t("mealPlanToday"),
    purchases: t("purchases"),
    calendarToday: t("calendarToday"),
  };
  return map[id];
}
