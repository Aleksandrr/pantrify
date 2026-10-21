"use client";

import { Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useSyncExternalStore } from "react";
import { useCanHousehold, usePermissions } from "@/modules/user/use-permissions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * Dashboard registry + visibility preferences + settings dialog
 * (iteration #13). The registry is the single source of widget ids, sizes
 * and sections; the settings dialog toggles widgets, persisted locally.
 */

export type WidgetId =
  | "stockValue"
  | "stockProducts"
  | "stockDue"
  | "stockOverdue"
  | "stockBelowMin"
  | "stockOpened"
  | "expensesChart"
  | "dueChart"
  | "groupsChart"
  | "shoppingOpen"
  | "recipesAfterPurchase"
  | "purchases"
  | "choresOverdue"
  | "choresToday"
  | "tasksOpen"
  | "tasksOverdue"
  | "batteriesDue"
  | "equipmentTotal"
  | "calendarToday"
  | "recipesCookable"
  | "recipesTotal"
  | "mealPlanToday";

export type WidgetSize = "sm" | "wide";
export type WidgetGroup = "stock" | "shopping" | "household" | "recipes";

export interface WidgetDef {
  id: WidgetId;
  size: WidgetSize;
  group: WidgetGroup;
}

/**
 * Section layout arithmetic (why this exact order): the desktop grid is
 * 4 columns, mobile is 2. Small = 1 cell, wide = 2. A section renders rows
 * without holes when its cells sum to a multiple of 4 (and every "sm" count
 * is even for mobile). Дом: wide + 6 sm → 4+4. Покупки: 2 sm + wide = 4.
 * Склад: 6 sm + due(2) → 4+4, then 2 wide charts = 4. Рецепты: 2 sm + wide = 4.
 * Group order (iteration #16, the user's call): дом → покупки → склад → рецепты;
 * «Сегодня» leads its group.
 */
export const WIDGETS: readonly WidgetDef[] = [
  { id: "calendarToday", size: "wide", group: "household" },
  { id: "choresOverdue", size: "sm", group: "household" },
  { id: "choresToday", size: "sm", group: "household" },
  { id: "tasksOpen", size: "sm", group: "household" },
  { id: "tasksOverdue", size: "sm", group: "household" },
  { id: "batteriesDue", size: "sm", group: "household" },
  { id: "equipmentTotal", size: "sm", group: "household" },
  { id: "shoppingOpen", size: "sm", group: "shopping" },
  { id: "recipesAfterPurchase", size: "sm", group: "shopping" },
  { id: "purchases", size: "wide", group: "shopping" },
  { id: "stockValue", size: "sm", group: "stock" },
  { id: "stockProducts", size: "sm", group: "stock" },
  { id: "stockDue", size: "sm", group: "stock" },
  { id: "stockOverdue", size: "sm", group: "stock" },
  { id: "stockBelowMin", size: "sm", group: "stock" },
  { id: "stockOpened", size: "sm", group: "stock" },
  { id: "dueChart", size: "wide", group: "stock" },
  { id: "expensesChart", size: "wide", group: "stock" },
  { id: "groupsChart", size: "wide", group: "stock" },
  { id: "recipesCookable", size: "sm", group: "recipes" },
  { id: "recipesTotal", size: "sm", group: "recipes" },
  { id: "mealPlanToday", size: "wide", group: "recipes" },
];

export const SECTION_ORDER: readonly { group: WidgetGroup; labelKey: "groupStock" | "groupShopping" | "groupHousehold" | "groupRecipes" }[] = [
  { group: "household", labelKey: "groupHousehold" },
  { group: "shopping", labelKey: "groupShopping" },
  { group: "stock", labelKey: "groupStock" },
  { group: "recipes", labelKey: "groupRecipes" },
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

export function useDashboardPrefs(): { hidden: ReadonlySet<string>; toggle: (id: WidgetId) => void; showAll: () => void } {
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

const GROUP_LABEL: Record<WidgetGroup, "groupStock" | "groupShopping" | "groupHousehold" | "groupRecipes"> = {
  stock: "groupStock",
  shopping: "groupShopping",
  household: "groupHousehold",
  recipes: "groupRecipes",
};

/** Widget visibility dialog: toggle each indicator, bring everything back. */
export function DashboardSettingsDialog({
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
    return canHousehold;
  };

  const sections = SECTION_ORDER.map(({ group }) => ({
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
          {sections.map(({ group, widgets }) =>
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
    expensesChart: t("expensesChart", { weeks: 8 }),
    dueChart: t("dueChart", { days: 14 }),
    groupsChart: t("groupsChart", { count: 5 }),
    shoppingOpen: t("shoppingOpen"),
    recipesAfterPurchase: t("afterPurchase"),
    purchases: t("purchases"),
    choresOverdue: t("choresOverdue"),
    choresToday: t("choresToday"),
    tasksOpen: t("tasksOpen"),
    tasksOverdue: t("tasksOverdue"),
    batteriesDue: t("batteriesDue"),
    equipmentTotal: t("equipmentTotal"),
    calendarToday: t("calendarToday"),
    recipesCookable: t("recipesCookable"),
    recipesTotal: t("recipesTotal"),
    mealPlanToday: t("mealPlanToday"),
  };
  return map[id];
}

