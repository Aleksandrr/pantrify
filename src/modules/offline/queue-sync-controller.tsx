"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useOfflineQueue } from "./use-offline-queue";

/**
 * Mounted once in the app shell: syncs the offline queue when connectivity
 * returns (and once at startup if anything is still pending), then reports
 * the outcome. All other consumers only read queue state via useOfflineQueue.
 */
export function QueueSyncController() {
  const { syncNow, pendingCount } = useOfflineQueue();
  const t = useTranslations("queue");
  const didInitialCheck = useRef(false);

  useEffect(() => {
    const report = (outcome: { synced: number; failed: number } | null): void => {
      if (outcome === null) return;
      if (outcome.synced > 0) toast.success(t("syncedToast", { count: outcome.synced }));
      if (outcome.failed > 0) toast.error(t("failedToast", { count: outcome.failed }));
    };

    const onOnline = (): void => {
      void syncNow().then(report);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [syncNow, t]);

  useEffect(() => {
    if (didInitialCheck.current) return;
    if (pendingCount > 0 && navigator.onLine) {
      didInitialCheck.current = true;
      void syncNow();
    }
  }, [pendingCount, syncNow]);

  return null;
}
