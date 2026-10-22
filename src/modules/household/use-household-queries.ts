"use client";

/**
 * Запросы домохозяйства (разрез use-household.ts, итерация #27).
 */

import { useQuery } from "@tanstack/react-query";
import {
  getBatteries,
  getBattery,
  getBatteryChargeCycles,
  getBatteryObjects,
  getChore,
  getChoreLog,
  getChoreObjects,
  getChores,
  getEquipment,
  getTaskCategories,
  getTaskObjects,
  getUsers,
} from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";

export function useChoresCurrent() {
  return useQuery({ queryKey: grocyKeys.choresCurrent, queryFn: () => getChores(), staleTime: 30_000 });
}

export function useChoreObjects() {
  return useQuery({ queryKey: grocyKeys.choreObjects, queryFn: () => getChoreObjects(), staleTime: 60_000 });
}

export function useUsers() {
  return useQuery({ queryKey: grocyKeys.users, queryFn: () => getUsers(), staleTime: 300_000 });
}

export function useTasks() {
  return useQuery({ queryKey: grocyKeys.tasks, queryFn: () => getTaskObjects(), staleTime: 30_000 });
}

export function useTaskCategories() {
  return useQuery({ queryKey: grocyKeys.taskCategories, queryFn: () => getTaskCategories(), staleTime: 60_000 });
}

export function useBatteriesCurrent() {
  return useQuery({ queryKey: grocyKeys.batteriesCurrent, queryFn: () => getBatteries(), staleTime: 30_000 });
}

/** Editable battery rows (/objects/batteries) — the only shape with userfields. */
export function useBatteryObjects() {
  return useQuery({ queryKey: grocyKeys.batteryObjects, queryFn: () => getBatteryObjects(), staleTime: 60_000 });
}

export function useEquipment() {
  return useQuery({ queryKey: grocyKeys.equipment, queryFn: () => getEquipment(), staleTime: 60_000 });
}

/** Recent executions of one chore — mounted only while its dialog is open. */
export function useChoreLog(choreId: number, limit = 15) {
  return useQuery({
    queryKey: grocyKeys.choreLog(choreId),
    queryFn: () => getChoreLog({ choreId, limit }),
    staleTime: 15_000,
  });
}

/** Recent charge cycles of one battery — mounted only while its dialog is open. */
export function useBatteryChargeCycles(batteryId: number, limit = 15) {
  return useQuery({
    queryKey: grocyKeys.batteryChargeCycles(batteryId),
    queryFn: () => getBatteryChargeCycles({ batteryId, limit }),
    staleTime: 15_000,
  });
}

/** GET /batteries/{id} — charge_cycles_count and last_charged (detail dialog). */
export function useBatteryDetail(batteryId: number) {
  return useQuery({
    queryKey: ["grocy", "batteries", batteryId],
    queryFn: () => getBattery(batteryId),
    staleTime: 15_000,
  });
}

/** GET /chores/{id} — tracked_count / average frequency (detail dialog). */
export function useChoreDetail(choreId: number) {
  return useQuery({
    queryKey: ["grocy", "chores", choreId],
    queryFn: () => getChore(choreId),
    staleTime: 15_000,
  });
}
