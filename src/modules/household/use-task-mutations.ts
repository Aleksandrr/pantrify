"use client";

/**
 * Мутации задач (разрез use-household.ts, итерация #27): завершение/откат
 * через офлайн-шов, CRUD задач и категорий.
 */

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  completeTask,
  createTask,
  createTaskCategory,
  deleteTask,
  deleteTaskCategory,
  undoTask,
  updateTask,
  updateTaskCategory,
} from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { setUserfieldValues } from "@/lib/grocy";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
import { dbNow } from "./household-logic";
import { type ScheduleOutcome, useInvalidation, useScheduleMutationBase } from "./household-mutation-base";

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
