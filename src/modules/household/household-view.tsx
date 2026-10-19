"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { BatteriesTab } from "./batteries-tab";
import { CalendarTab } from "@/modules/calendar/calendar-view";
import { ChoresTab } from "./chores-tab";
import { EquipmentTab } from "./equipment-tab";
import { TasksTab } from "./tasks-tab";
import type { CalendarEventTarget } from "@/modules/calendar/calendar-logic";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Household module (plans/005 + plans/008): chores / tasks / batteries /
 *  equipment / calendar — the aggregate month view lives here too. */
export function HouseholdView({
  onOpenProduct,
  onOpenRecipe,
  onOpenMealPlan,
}: {
  onOpenProduct: (productId: number) => void;
  onOpenRecipe: (recipeId: number) => void;
  onOpenMealPlan: () => void;
}) {
  const t = useTranslations("household");
  const [tab, setTab] = useState<"chores" | "tasks" | "batteries" | "equipment" | "calendar">("chores");
  const [focusChoreId, setFocusChoreId] = useState<number | null>(null);
  const [focusBatteryId, setFocusBatteryId] = useState<number | null>(null);

  const onOpenEvent = (target: CalendarEventTarget): void => {
    switch (target.kind) {
      case "product":
        onOpenProduct(target.productId);
        return;
      case "recipe":
        onOpenRecipe(target.recipeId);
        return;
      case "mealplan":
        onOpenMealPlan();
        return;
      case "task":
        setTab("tasks");
        return;
      case "chore":
        setFocusChoreId(target.choreId);
        setTab("chores");
        return;
      case "battery":
        setFocusBatteryId(target.batteryId);
        setTab("batteries");
        return;
    }
  };

  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        setTab(
          value === "tasks"
            ? "tasks"
            : value === "batteries"
              ? "batteries"
              : value === "equipment"
                ? "equipment"
                : value === "calendar"
                  ? "calendar"
                  : "chores",
        )
      }
    >
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        <TabsTrigger value="chores">{t("tabChores")}</TabsTrigger>
        <TabsTrigger value="tasks">{t("tabTasks")}</TabsTrigger>
        <TabsTrigger value="batteries">{t("tabBatteries")}</TabsTrigger>
        <TabsTrigger value="equipment">{t("tabEquipment")}</TabsTrigger>
        <TabsTrigger value="calendar">{t("tabCalendar")}</TabsTrigger>
      </TabsList>
      <TabsContent value="chores" className="mt-4">
        <ChoresTab focusChoreId={focusChoreId} onFocusHandled={() => setFocusChoreId(null)} />
      </TabsContent>
      <TabsContent value="tasks" className="mt-4">
        <TasksTab />
      </TabsContent>
      <TabsContent value="batteries" className="mt-4">
        <BatteriesTab focusBatteryId={focusBatteryId} onFocusHandled={() => setFocusBatteryId(null)} />
      </TabsContent>
      <TabsContent value="equipment" className="mt-4">
        <EquipmentTab />
      </TabsContent>
      <TabsContent value="calendar" className="mt-4">
        <CalendarTab onOpenEvent={onOpenEvent} />
      </TabsContent>
    </Tabs>
  );
}
