"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { BatteriesTab } from "./batteries-tab";
import { ChoresTab } from "./chores-tab";
import { EquipmentTab } from "./equipment-tab";
import { TasksTab } from "./tasks-tab";
import type { HouseholdTab } from "@/components/app-shell/view-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Household module (plans/005 + plans/008): chores / tasks / batteries /
 *  equipment. The calendar moved to its own sidebar view (iteration #10);
 *  ?tab= deep-links from the calendar's event navigation — the app shell
 *  re-mounts this view with a key when the deep-link changes. */
export function HouseholdView({
  initialTab = "chores",
  focusChoreId = null,
  focusBatteryId = null,
}: {
  initialTab?: HouseholdTab;
  focusChoreId?: number | null;
  focusBatteryId?: number | null;
}) {
  const t = useTranslations("household");
  const [tab, setTab] = useState<HouseholdTab>(initialTab);
  // Focus ids arrive from calendar deep-links; cleared once the detail dialog
  // is dismissed (state, not URL — back/forward does not reopen the dialog).
  const [focusChore, setFocusChore] = useState<number | null>(focusChoreId);
  const [focusBattery, setFocusBattery] = useState<number | null>(focusBatteryId);

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const next = value === "tasks" || value === "batteries" || value === "equipment" ? value : "chores";
        setTab(next);
      }}
    >
      <TabsList className="h-auto max-w-full flex-wrap justify-start">
        <TabsTrigger value="chores">{t("tabChores")}</TabsTrigger>
        <TabsTrigger value="tasks">{t("tabTasks")}</TabsTrigger>
        <TabsTrigger value="batteries">{t("tabBatteries")}</TabsTrigger>
        <TabsTrigger value="equipment">{t("tabEquipment")}</TabsTrigger>
      </TabsList>
      <TabsContent value="chores" className="mt-4">
        <ChoresTab focusChoreId={focusChore} onFocusHandled={() => setFocusChore(null)} />
      </TabsContent>
      <TabsContent value="tasks" className="mt-4">
        <TasksTab />
      </TabsContent>
      <TabsContent value="batteries" className="mt-4">
        <BatteriesTab focusBatteryId={focusBattery} onFocusHandled={() => setFocusBattery(null)} />
      </TabsContent>
      <TabsContent value="equipment" className="mt-4">
        <EquipmentTab />
      </TabsContent>
    </Tabs>
  );
}
