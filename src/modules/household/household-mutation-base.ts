"use client";

/**
 * Общая база мутаций домохозяйства (разрез use-household.ts, итерация #27):
 * инвалидация запросов и офлайн-шов запланированных действий.
 */

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { translateGrocyError } from "@/lib/grocy/errors";

export function useInvalidation() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}

export type ScheduleOutcome = { status: "queued" } | { status: "synced" };

export function useScheduleMutationBase() {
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
