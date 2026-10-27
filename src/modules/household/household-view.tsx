"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { BatteriesTab } from "./batteries-tab";
import { ChoresTab } from "./chores-tab";
import { EquipmentTab } from "./equipment-tab";
import { TasksTab } from "./tasks-tab";
import type { HouseholdTab } from "@/components/app-shell/view-router";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { usePermissions } from "@/modules/user/use-permissions";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Household module (plans/005 + plans/008): chores / tasks / batteries /
 *  equipment. The calendar moved to its own sidebar view (iteration #10);
 *  ?tab= deep-links from the calendar's event navigation — the app shell
 *  re-mounts this view with a key when the deep-link changes. Tabs outside
 *  the user's permission scope are hidden (iteration #11). */
export function HouseholdView({
  initialTab = "chores",
  focusChoreId = null,
  focusBatteryId = null,
  focusTaskId = null,
  focusEquipmentId = null,
}: {
  initialTab?: HouseholdTab;
  focusChoreId?: number | null;
  focusBatteryId?: number | null;
  focusTaskId?: number | null;
  focusEquipmentId?: number | null;
}) {
  const t = useTranslations("household");
  const { can } = usePermissions();
  const [tab, setTab] = useState<HouseholdTab>(initialTab);
  // Focus ids arrive from calendar/QR deep-links; cleared once the detail
  // dialog is dismissed (state, not URL — back/forward does not reopen it).
  const [focusChore, setFocusChore] = useState<number | null>(focusChoreId);
  const [focusBattery, setFocusBattery] = useState<number | null>(focusBatteryId);
  const [focusTask, setFocusTask] = useState<number | null>(focusTaskId);
  const [focusEquipment, setFocusEquipment] = useState<number | null>(focusEquipmentId);

  const allowed = useMemo(
    () => ({
      chores: can("CHORES"),
      tasks: can("TASKS"),
      batteries: can("BATTERIES"),
      equipment: can("EQUIPMENT"),
    }),
    [can],
  );
  const tabAllowed = (value: HouseholdTab): boolean =>
    value === "chores"
      ? allowed.chores
      : value === "tasks"
        ? allowed.tasks
        : value === "batteries"
          ? allowed.batteries
          : allowed.equipment;

  // The primary strip is the swipe target: a horizontal swipe over the
  // content steps to the neighbouring tab (iteration #20).
  const tabValues = useMemo<HouseholdTab[]>(
    () =>
      [
        allowed.chores ? "chores" : null,
        allowed.tasks ? "tasks" : null,
        allowed.batteries ? "batteries" : null,
        allowed.equipment ? "equipment" : null,
      ].filter((value): value is HouseholdTab => value !== null),
    [allowed],
  );
  useSwipeTabs({
    values: tabValues,
    current: tab,
    step: (delta) => {
      const next = tabValues[tabValues.indexOf(tab) + delta];
      if (next !== undefined) setTab(next);
    },
  });

  return (
    <Tabs
      value={tab}
      onValueChange={(value) => {
        const next = value === "tasks" || value === "batteries" || value === "equipment" ? value : "chores";
        setTab(next);
      }}
    >
      <TabsList>
        {allowed.chores && <TabsTrigger value="chores">{t("tabChores")}</TabsTrigger>}
        {allowed.tasks && <TabsTrigger value="tasks">{t("tabTasks")}</TabsTrigger>}
        {allowed.batteries && <TabsTrigger value="batteries">{t("tabBatteries")}</TabsTrigger>}
        {allowed.equipment && <TabsTrigger value="equipment">{t("tabEquipment")}</TabsTrigger>}
      </TabsList>
      {allowed.chores && (
        <TabsContent value="chores" className="mt-4">
          <ChoresTab focusChoreId={focusChore} onFocusHandled={() => setFocusChore(null)} />
        </TabsContent>
      )}
      {allowed.tasks && (
        <TabsContent value="tasks" className="mt-4">
          <TasksTab focusTaskId={focusTask} onFocusHandled={() => setFocusTask(null)} />
        </TabsContent>
      )}
      {allowed.batteries && (
        <TabsContent value="batteries" className="mt-4">
          <BatteriesTab focusBatteryId={focusBattery} onFocusHandled={() => setFocusBattery(null)} />
        </TabsContent>
      )}
      {allowed.equipment && (
        <TabsContent value="equipment" className="mt-4">
          <EquipmentTab focusEquipmentId={focusEquipment} onFocusHandled={() => setFocusEquipment(null)} />
        </TabsContent>
      )}
      {/* A deep-link to a forbidden tab degrades to nothing rendered; the
          app shell's nav already hides such links, so this is a safety net. */}
      {!tabAllowed(tab) && (
        <p className="mt-8 text-sm text-muted-foreground" role="status">
          {t("noPermissionTab")}
        </p>
      )}
    </Tabs>
  );
}
