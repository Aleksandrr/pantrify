"use client";

/**
 * Мутации дел (разрез use-household.ts, итерация #27): выполнение через
 * офлайн-шов, откат, CRUD, перенос и объединение.
 */

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  calculateNextChoreAssignments,
  createChore,
  deleteChore,
  executeChore,
  mergeChores,
  undoChoreExecution,
  updateChore,
} from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { setUserfieldValues } from "@/lib/grocy";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
import { dbNow, type ChoreFormValues, choreFormToBody, rescheduleToBody } from "./household-logic";
import { type ScheduleOutcome, useInvalidation, useScheduleMutationBase } from "./household-mutation-base";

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
