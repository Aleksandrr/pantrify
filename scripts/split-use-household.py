#!/usr/bin/env python3
"""Разрез use-household.ts (итерация #27): база, queries, мутации по сущностям."""
from pathlib import Path

SRC = Path("/home/z/my-project/src/modules/household/use-household.ts")
lines = SRC.read_text().split("\n")  # 0-indexed; file lines are 1-indexed

def take(a: int, b: int) -> str:
    """Lines a..b inclusive (1-indexed)."""
    return "\n".join(lines[a - 1 : b])

# ── household-mutation-base.ts ────────────────────────────────────────────────
base = """\"use client\";

/**
 * Общая база мутаций домохозяйства (разрез use-household.ts, итерация #27):
 * инвалидация запросов и офлайн-шов запланированных действий.
 */

import { useQueryClient } from \"@tanstack/react-query\";
import { useTranslations } from \"next-intl\";
import { toast } from \"sonner\";
import { translateGrocyError } from \"@/lib/grocy/errors\";

export function useInvalidation() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: [\"grocy\"] });
}

export type ScheduleOutcome = { status: \"queued\" } | { status: \"synced\" };

export function useScheduleMutationBase() {
  const queryClient = useQueryClient();
  const tCommon = useTranslations(\"common\");

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: [\"grocy\"] });
  };

  return {
    invalidate,
    onSuccessQueued(): ScheduleOutcome {
      toast.info(tCommon(\"queuedOffline\"));
      return { status: \"queued\" };
    },
    onError(error: unknown): void {
      toast.error(translateGrocyError(error, tCommon));
    },
  };
}
"""
Path("/home/z/my-project/src/modules/household/household-mutation-base.ts").write_text(base)

# ── use-household-queries.ts ──────────────────────────────────────────────────
queries = """\"use client\";

/**
 * Запросы домохозяйства (разрез use-household.ts, итерация #27).
 */

import { useQuery } from \"@tanstack/react-query\";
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
} from \"@/lib/grocy\";
import { grocyKeys } from \"@/lib/grocy/query-keys\";

""" + take(71, 138).replace("\nuseChoresCurrent", "\nexport function useChoresCurrent", 1)
# ensure every function is exported in the moved block
queries = queries.replace("\nfunction ", "\nexport function ")
Path("/home/z/my-project/src/modules/household/use-household-queries.ts").write_text(queries + "\n")

# ── use-chore-mutations.ts ────────────────────────────────────────────────────
chore = """\"use client\";

/**
 * Мутации дел (разрез use-household.ts, итерация #27): выполнение через
 * офлайн-шов, откат, CRUD, перенос и объединение.
 */

import { useMutation } from \"@tanstack/react-query\";
import { useTranslations } from \"next-intl\";
import { toast } from \"sonner\";
import {
  calculateNextChoreAssignments,
  createChore,
  deleteChore,
  executeChore,
  mergeChores,
  undoChoreExecution,
  updateChore,
} from \"@/lib/grocy\";
import { translateGrocyError } from \"@/lib/grocy/errors\";
import { setUserfieldValues } from \"@/lib/grocy\";
import { useQueuedMutationRun } from \"@/modules/offline/use-offline-queue\";
import { dbNow, type ChoreFormValues, choreFormToBody, rescheduleToBody } from \"./household-logic\";
import { useInvalidation, useScheduleMutationBase } from \"./household-mutation-base\";

""" + take(164, 188) + "\n\n" + take(256, 265) + "\n\n" + take(279, 354) + "\n"
Path("/home/z/my-project/src/modules/household/use-chore-mutations.ts").write_text(chore)

# ── use-battery-mutations.ts ──────────────────────────────────────────────────
battery = """\"use client\";

/**
 * Мутации батареек (разрез use-household.ts, итерация #27): зарядка через
 * офлайн-шов, откат цикла, CRUD.
 */

import { useMutation } from \"@tanstack/react-query\";
import { useTranslations } from \"next-intl\";
import { toast } from \"sonner\";
import { chargeBattery, createBattery, deleteBattery, undoBatteryChargeCycle, updateBattery } from \"@/lib/grocy\";
import { translateGrocyError } from \"@/lib/grocy/errors\";
import { setUserfieldValues } from \"@/lib/grocy\";
import { useQueuedMutationRun } from \"@/modules/offline/use-offline-queue\";
import { dbNow, type BatteryFormValues, batteryFormToBody } from \"./household-logic\";
import { useInvalidation, useScheduleMutationBase } from \"./household-mutation-base\";

""" + take(190, 213) + "\n\n" + take(267, 275) + "\n\n" + take(356, 387) + "\n"
Path("/home/z/my-project/src/modules/household/use-battery-mutations.ts").write_text(battery)

# ── use-equipment-mutations.ts ────────────────────────────────────────────────
equipment = """\"use client\";

/**
 * Мутации оборудования (разрез use-household.ts, итерация #27): CRUD с
 * инструкцией (файловая группа equipmentmanuals) и юзерфилдами.
 */

import { useMutation } from \"@tanstack/react-query\";
import { useTranslations } from \"next-intl\";
import { toast } from \"sonner\";
import { createEquipment, deleteFile, deleteObject, putFile, updateEquipment } from \"@/lib/grocy\";
import { translateGrocyError } from \"@/lib/grocy/errors\";
import { setUserfieldValues } from \"@/lib/grocy\";
import { useInvalidation } from \"./household-mutation-base\";

""" + take(389, 464) + "\n"
Path("/home/z/my-project/src/modules/household/use-equipment-mutations.ts").write_text(equipment)

# ── use-task-mutations.ts ─────────────────────────────────────────────────────
task = """\"use client\";

/**
 * Мутации задач (разрез use-household.ts, итерация #27): завершение/откат
 * через офлайн-шов, CRUD задач и категорий.
 */

import { useMutation } from \"@tanstack/react-query\";
import { useTranslations } from \"next-intl\";
import { toast } from \"sonner\";
import {
  completeTask,
  createTask,
  createTaskCategory,
  deleteTask,
  deleteTaskCategory,
  undoTask,
  updateTask,
  updateTaskCategory,
} from \"@/lib/grocy\";
import { translateGrocyError } from \"@/lib/grocy/errors\";
import { setUserfieldValues } from \"@/lib/grocy\";
import { useQueuedMutationRun } from \"@/modules/offline/use-offline-queue\";
import { dbNow } from \"./household-logic\";
import { useInvalidation, useScheduleMutationBase } from \"./household-mutation-base\";

""" + take(215, 254) + "\n\n" + take(466, 539) + "\n"
Path("/home/z/my-project/src/modules/household/use-task-mutations.ts").write_text(task)

# ── use-household.ts → barrel ─────────────────────────────────────────────────
barrel = """\"use client\";

/**
 * Barrel хуков домохозяйства (разрез итерации #27): запросы здесь
 * use-household-queries, мутации — по сущностям в use-*-mutations.
 */

export {
  useBatteryChargeCycles,
  useBatteryDetail,
  useBatteryObjects,
  useBatteriesCurrent,
  useChoreDetail,
  useChoreLog,
  useChoreObjects,
  useChoresCurrent,
  useEquipment,
  useTaskCategories,
  useTasks,
  useUsers,
} from \"./use-household-queries\";
export {
  useDeleteChore,
  useExecuteChore,
  useMergeChores,
  useRescheduleChore,
  useSaveChore,
  useUndoChoreExecution,
} from \"./use-chore-mutations\";
export {
  useChargeBattery,
  useDeleteBattery,
  useSaveBattery,
  useUndoBatteryChargeCycle,
} from \"./use-battery-mutations\";
export { useDeleteEquipment, useSaveEquipment, type EquipmentFormValues } from \"./use-equipment-mutations\";
export {
  useCompleteTask,
  useDeleteTask,
  useDeleteTaskCategory,
  useSaveTask,
  useSaveTaskCategory,
  useUndoTask,
  type TaskFormValues,
} from \"./use-task-mutations\";
"""
SRC.write_text(barrel)
print("use-household split complete")
for name in [
    "household-mutation-base.ts",
    "use-household-queries.ts",
    "use-chore-mutations.ts",
    "use-battery-mutations.ts",
    "use-equipment-mutations.ts",
    "use-task-mutations.ts",
    "use-household.ts",
]:
    p = Path("/home/z/my-project/src/modules/household") / name
    print(p.name, len(p.read_text().split("\n")))
