"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { BatteriesTab } from "./batteries-tab";
import { ChoresTab } from "./chores-tab";
import { EquipmentTab } from "./equipment-tab";
import { TasksTab } from "./tasks-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Household module (plans/005): chores / tasks / batteries / equipment. */
export function HouseholdView() {
  const t = useTranslations("household");
  const [tab, setTab] = useState<"chores" | "tasks" | "batteries" | "equipment">("chores");
  return (
    <Tabs
      value={tab}
      onValueChange={(value) =>
        setTab(
          value === "tasks" ? "tasks" : value === "batteries" ? "batteries" : value === "equipment" ? "equipment" : "chores",
        )
      }
    >
      <TabsList>
        <TabsTrigger value="chores">{t("tabChores")}</TabsTrigger>
        <TabsTrigger value="tasks">{t("tabTasks")}</TabsTrigger>
        <TabsTrigger value="batteries">{t("tabBatteries")}</TabsTrigger>
        <TabsTrigger value="equipment">{t("tabEquipment")}</TabsTrigger>
      </TabsList>
      <TabsContent value="chores" className="mt-4">
        <ChoresTab />
      </TabsContent>
      <TabsContent value="tasks" className="mt-4">
        <TasksTab />
      </TabsContent>
      <TabsContent value="batteries" className="mt-4">
        <BatteriesTab />
      </TabsContent>
      <TabsContent value="equipment" className="mt-4">
        <EquipmentTab />
      </TabsContent>
    </Tabs>
  );
}
