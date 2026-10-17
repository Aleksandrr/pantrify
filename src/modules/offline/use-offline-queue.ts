"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { queueKeys } from "@/lib/grocy/query-keys";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { applyOptimisticOp } from "./optimistic";
import { executeQueueOp, isRetryableNetworkError } from "./queue-registry";
import { getQueueStore } from "./queue-storage";
import { syncQueue } from "./queue-sync";
import type { QueueItem, QueueOp, SyncOutcome } from "./queue-types";

/** Module-wide sync lock: concurrent syncNow() calls share one pass. */
let syncInFlight: Promise<SyncOutcome> | null = null;

export interface OfflineQueueApi {
  items: QueueItem[];
  pendingCount: number;
  isSyncing: boolean;
  enqueue: (op: QueueOp, productName: string | null) => Promise<void>;
  syncNow: () => Promise<SyncOutcome | null>;
  discard: (id: string) => Promise<void>;
  discardAll: () => Promise<void>;
}

export function useOfflineQueue(): OfflineQueueApi {
  const qc = useQueryClient();
  const [isSyncing, setIsSyncing] = useState(false);

  const { data: items } = useQuery({
    queryKey: queueKeys.all,
    queryFn: () => getQueueStore().getAll(),
    // Queue state is local truth, not server state — keep it fresh.
    staleTime: 0,
    gcTime: Infinity,
  });

  const refresh = useCallback(async () => {
    await qc.invalidateQueries({ queryKey: queueKeys.all });
  }, [qc]);

  const enqueue = useCallback(
    async (op: QueueOp, productName: string | null) => {
      console.warn("[dbg] enqueue start", op.kind);
      await getQueueStore().put({
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        op,
        productName,
        attempts: 0,
        lastError: null,
      });
      console.warn("[dbg] put done");
      applyOptimisticOp(qc, op);
      console.warn("[dbg] optimistic done");
      await refresh();
      console.warn("[dbg] refresh done");
    },
    [qc, refresh],
  );

  const syncNow = useCallback(async (): Promise<SyncOutcome | null> => {
    if (syncInFlight !== null || !navigator.onLine) return null;
    const run = (async () => {
      setIsSyncing(true);
      try {
        const outcome = await syncQueue(getQueueStore(), {
          execute: executeQueueOp,
          isNetworkError: isRetryableNetworkError,
        });
        await qc.invalidateQueries({ queryKey: queueKeys.all });
        if (outcome.synced > 0 || outcome.failed > 0 || outcome.discarded > 0) {
          await qc.invalidateQueries({ queryKey: ["grocy"] });
        }
        return outcome;
      } finally {
        setIsSyncing(false);
      }
    })();
    syncInFlight = run;
    try {
      return await run;
    } finally {
      syncInFlight = null;
    }
  }, [qc]);

  const discard = useCallback(
    async (id: string) => {
      await getQueueStore().delete(id);
      // Roll optimistic patches back by refetching the server truth.
      await qc.invalidateQueries({ queryKey: ["grocy"] });
      await refresh();
    },
    [qc, refresh],
  );

  const discardAll = useCallback(async () => {
    for (const item of items ?? []) await getQueueStore().delete(item.id);
    await qc.invalidateQueries({ queryKey: ["grocy"] });
    await refresh();
  }, [items, qc, refresh]);

  return {
    items: items ?? [],
    pendingCount: items?.length ?? 0,
    isSyncing,
    enqueue,
    syncNow,
    discard,
    discardAll,
  };
}

export type QueuedRunOutcome<R> = { status: "queued" } | { status: "synced"; result: R };

/**
 * Run a mutation now when online; enqueue it (with an optimistic cache patch)
 * when offline or when the network drops mid-request. This is the single seam
 * through which every stock/shopping mutation flows.
 */
export function useQueuedMutationRun(): {
  run: <R>(params: { op: QueueOp; productName: string | null; execute: () => Promise<R> }) => Promise<QueuedRunOutcome<R>>;
} {
  const { enqueue } = useOfflineQueue();
  const online = useOnlineStatus();
  const run = useCallback(
    async <R>(params: {
      op: QueueOp;
      productName: string | null;
      execute: () => Promise<R>;
    }): Promise<QueuedRunOutcome<R>> => {
      console.warn("[dbg] run start, online=", online, params.op.kind);
      if (!online) {
        await enqueue(params.op, params.productName);
        return { status: "queued" };
      }
      try {
        const result = await params.execute();
        return { status: "synced", result };
      } catch (error) {
        if (isRetryableNetworkError(error)) {
          await enqueue(params.op, params.productName);
          return { status: "queued" };
        }
        throw error;
      }
    },
    [enqueue, online],
  );

  return { run };
}
