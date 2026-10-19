"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  calculateNextChoreAssignments,
  chargeBattery,
  completeTask,
  createBattery,
  createChore,
  createEquipment,
  createTask,
  createTaskCategory,
  deleteBattery,
  deleteChore,
  deleteObject,
  deleteTask,
  deleteTaskCategory,
  executeChore,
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
  mergeChores,
  undoBatteryChargeCycle,
  undoChoreExecution,
  undoTask,
  updateBattery,
  updateChore,
  updateEquipment,
  updateTask,
  updateTaskCategory,
  getUsers,
  deleteFile,
  putFile,
} from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { setUserfieldValues } from "@/lib/grocy";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
import {
  dbNow,
  type BatteryFormValues,
  type ChoreFormValues,
  batteryFormToBody,
  choreFormToBody,
  rescheduleToBody,
} from "./household-logic";

/**
 * Household data + mutations (plans/005). Schedule actions (execute / charge /
 * complete) flow through the offline queue seam; reference CRUD is online-only
 * like master data (atomicity of composite operations, architecture.md).
 */

function useInvalidation() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}

// ─── Queries ────────────────────────────────────────────────────────────────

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

// ─── Schedule actions (offline seam) ────────────────────────────────────────

type ScheduleOutcome = { status: "queued" } | { status: "synced" };

function useScheduleMutationBase() {
  const queryClient = useQueryClient();
  const tCommon = useTranslations("common");

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: ["grocy"] });
  };

  return {
    invalidate,
    onSuccessQueued(): ScheduleOutcome {
      toast.info(tCommon("queuedOffline"));
      return { status: "queued" };
    },
    onError(error: unknown): void {
      toast.error(translateGrocyError(error, tCommon));
    },
  };
}

export function useExecuteChore() {
  const base = useScheduleMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (input: {
      choreId: number;
      choreName: string;
      trackedTime?: string | undefined;
      skipped?: boolean | undefined;
    }): Promise<ScheduleOutcome> => {
      const trackedTime = input.trackedTime ?? dbNow();
      const outcome = await run({
        op: { kind: "chore.execute", choreId: input.choreId, trackedTime, skipped: input.skipped ?? false },
        productName: input.choreName,
        execute: () => executeChore(input.choreId, { tracked_time: trackedTime, skipped: input.skipped ?? false }),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useChargeBattery() {
  const base = useScheduleMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (input: {
      batteryId: number;
      batteryName: string;
      trackedTime?: string | undefined;
    }): Promise<ScheduleOutcome> => {
      const trackedTime = input.trackedTime ?? dbNow();
      const outcome = await run({
        op: { kind: "battery.charge", batteryId: input.batteryId, trackedTime },
        productName: input.batteryName,
        execute: () => chargeBattery(input.batteryId, { tracked_time: trackedTime }),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useCompleteTask() {
  const base = useScheduleMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (input: { taskId: number; taskName: string }): Promise<ScheduleOutcome> => {
      const doneTime = dbNow();
      const outcome = await run({
        op: { kind: "task.complete", taskId: input.taskId, doneTime },
        productName: input.taskName,
        execute: () => completeTask(input.taskId, { done_time: doneTime }),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useUndoTask() {
  const base = useScheduleMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (input: { taskId: number; taskName: string }): Promise<ScheduleOutcome> => {
      const outcome = await run({
        op: { kind: "task.undo", taskId: input.taskId },
        productName: input.taskName,
        execute: () => undoTask(input.taskId),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

/** Undo needs the server-side execution row id — online only by design. */
export function useUndoChoreExecution() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (executionId: number) => undoChoreExecution(executionId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useUndoBatteryChargeCycle() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (chargeCycleId: number) => undoBatteryChargeCycle(chargeCycleId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

// ─── Reference CRUD (online-only) ───────────────────────────────────────────

export function useSaveChore() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: ChoreFormValues): Promise<number> => {
      const body = choreFormToBody(values);
      let choreId = values.id;
      if (values.id === null) {
        const created = await createChore(body);
        choreId = created.created_object_id;
      } else {
        await updateChore(values.id, body);
      }
      if (values.userfieldValues !== null && choreId !== null) {
        await setUserfieldValues("chores", choreId, values.userfieldValues);
      }
      // Stock UI recalculates the next assigned user after every save
      // (choreform.js); the chore row itself is already saved at this point,
      // so a recalc failure must not surface as a failed save.
      if (choreId !== null) {
        try {
          await calculateNextChoreAssignments(choreId);
        } catch {
          // best-effort — tracking executions recalculates server-side anyway
        }
      }
      return choreId as number;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Shifts only the next execution (plans/009): PUT two columns + recalc. */
export function useRescheduleChore() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (input: { choreId: number; dateValue: string | null; userId: number | null }) => {
      await updateChore(input.choreId, rescheduleToBody({ dateValue: input.dateValue, userId: input.userId }));
      try {
        await calculateNextChoreAssignments(input.choreId);
      } catch {
        // best-effort (same as stock: reschedule then recalc)
      }
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** POST /chores/{keep}/merge/{remove} — journal moves, absorbed chore is gone. */
export function useMergeChores() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  const t = useTranslations("household");
  return useMutation({
    mutationFn: (input: { choreIdToKeep: number; choreIdToRemove: number }) =>
      mergeChores(input.choreIdToKeep, input.choreIdToRemove),
    onSuccess: () => {
      toast.success(t("mergeSuccess"));
      invalidate();
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteChore() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (choreId: number) => deleteChore(choreId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useSaveBattery() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: BatteryFormValues): Promise<number> => {
      const body = batteryFormToBody(values);
      let batteryId = values.id;
      if (values.id === null) {
        const created = await createBattery(body);
        batteryId = created.created_object_id;
      } else {
        await updateBattery(values.id, body);
      }
      if (values.userfieldValues !== null && batteryId !== null) {
        await setUserfieldValues("batteries", batteryId, values.userfieldValues);
      }
      return batteryId as number;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteBattery() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (batteryId: number) => deleteBattery(batteryId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export interface EquipmentFormValues {
  id: number | null;
  name: string;
  description: string;
  userfieldValues: Record<string, string> | null;
  /** Instruction manual change (iteration #13): null = keep as-is. */
  manual: { mode: "replace"; file: File } | { mode: "remove" } | null;
  /** The manual file name currently referenced by the row (for replacement). */
  oldManualFileName: string | null;
}

export function useSaveEquipment() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: EquipmentFormValues): Promise<number> => {
      const body: Record<string, unknown> = {
        name: values.name,
        description: values.description.trim().length > 0 ? values.description : null,
      };
      // Row first — Grocy's own order (the file column is written after the
      // row exists, mirroring the avatar flow).
      let equipmentId = values.id;
      if (values.id === null) {
        const created = await createEquipment(body);
        equipmentId = created.created_object_id;
      } else {
        await updateEquipment(values.id, body);
      }
      // Instruction manual bytes → the equipmentmanuals file group. PUT fails
      // with 400 when the file exists (fopen 'xb'), so a replacement deletes
      // the superseded file first; failures to delete are swallowed (orphan
      // files are harmless).
      if (values.manual !== null) {
        const fileName = values.manual.mode === "replace" ? buildManualFileName(values.manual.file) : null;
        if (equipmentId !== null) {
          await updateEquipment(equipmentId, { instruction_manual_file_name: fileName });
        }
        if (values.manual.mode === "replace") {
          const oldName = values.oldManualFileName;
          if (oldName !== null && oldName.length > 0) {
            await deleteFile("equipmentmanuals", oldName).catch(() => undefined);
          }
          await putFile("equipmentmanuals", fileName as string, await values.manual.file.arrayBuffer());
        }
      }
      if (values.userfieldValues !== null && equipmentId !== null) {
        await setUserfieldValues("equipment", equipmentId, values.userfieldValues);
      }
      return equipmentId as number;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Stored file name for a newly picked manual (slugified, keeps .pdf). */
function buildManualFileName(file: File): string {
  const base = file.name
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9а-яё]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  const safeBase = base.length > 0 ? base : "manual";
  return `${safeBase}.pdf`;
}

export function useDeleteEquipment() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (equipmentId: number) => deleteObject("equipment", equipmentId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export interface TaskFormValues {
  id: number | null;
  name: string;
  description: string;
  dueDate: string;
  categoryId: string;
  assignedToUserId: string;
  userfieldValues: Record<string, string> | null;
}

export function useSaveTask() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: TaskFormValues): Promise<number> => {
      const body: Record<string, unknown> = {
        name: values.name,
        description: values.description.trim().length > 0 ? values.description : null,
        due_date: values.dueDate.length > 0 ? values.dueDate : null,
        category_id: values.categoryId !== "none" ? Number(values.categoryId) : null,
        assigned_to_user_id: values.assignedToUserId !== "none" ? Number(values.assignedToUserId) : null,
      };
      let taskId = values.id;
      if (values.id === null) {
        const created = await createTask(body);
        taskId = created.created_object_id;
      } else {
        await updateTask(values.id, body);
      }
      if (values.userfieldValues !== null && taskId !== null) {
        await setUserfieldValues("tasks", taskId, values.userfieldValues);
      }
      return taskId as number;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteTask() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (taskId: number) => deleteTask(taskId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useSaveTaskCategory() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: async (values: { id: number | null; name: string }): Promise<void> => {
      if (values.id === null) {
        await createTaskCategory({ name: values.name });
      } else {
        await updateTaskCategory(values.id, { name: values.name });
      }
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteTaskCategory() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (categoryId: number) => deleteTaskCategory(categoryId),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}
