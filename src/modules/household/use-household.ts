"use client";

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
} from "./use-household-queries";
export {
  useDeleteChore,
  useExecuteChore,
  useMergeChores,
  useRescheduleChore,
  useSaveChore,
  useUndoChoreExecution,
} from "./use-chore-mutations";
export {
  useChargeBattery,
  useDeleteBattery,
  useSaveBattery,
  useUndoBatteryChargeCycle,
} from "./use-battery-mutations";
export { useDeleteEquipment, useSaveEquipment, type EquipmentFormValues } from "./use-equipment-mutations";
export {
  useCompleteTask,
  useDeleteTask,
  useDeleteTaskCategory,
  useSaveTask,
  useSaveTaskCategory,
  useUndoTask,
  type TaskFormValues,
} from "./use-task-mutations";
