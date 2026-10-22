"use client";

/**
 * Мутации батареек (разрез use-household.ts, итерация #27): зарядка через
 * офлайн-шов, откат цикла, CRUD.
 */

import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { chargeBattery, createBattery, deleteBattery, undoBatteryChargeCycle, updateBattery } from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { setUserfieldValues } from "@/lib/grocy";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
import { dbNow, type BatteryFormValues, batteryFormToBody } from "./household-logic";
import { type ScheduleOutcome, useInvalidation, useScheduleMutationBase } from "./household-mutation-base";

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

export function useUndoBatteryChargeCycle() {
  const invalidate = useInvalidation();
  const tCommon = useTranslations("common");
  return useMutation({
    mutationFn: (chargeCycleId: number) => undoBatteryChargeCycle(chargeCycleId),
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
