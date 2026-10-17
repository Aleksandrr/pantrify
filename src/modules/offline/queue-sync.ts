import type { QueueStore } from "./queue-storage";
import { type QueueOp, queueItemSchema, type SyncOutcome } from "./queue-types";

/**
 * FIFO sync engine. Pure with respect to the store and executor seams, so the
 * whole decision table (success / server failure / network drop / corruption)
 * is unit-testable without a browser.
 */

export interface QueueExecutors {
  execute(op: QueueOp): Promise<void>;
  /** True when the error means "we are offline again" — sync stops, items stay queued. */
  isNetworkError(error: unknown): boolean;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export async function syncQueue(store: QueueStore, exec: QueueExecutors): Promise<SyncOutcome> {
  const rows = await store.getAll();

  const outcome: SyncOutcome = { synced: 0, failed: 0, discarded: 0, stoppedOffline: false };

  for (const row of rows) {
    const parsed = queueItemSchema.safeParse(row);
    if (!parsed.success) {
      await store.delete(String((row as { id?: unknown }).id ?? ""));
      outcome.discarded++;
      continue;
    }
    const item = parsed.data;
    try {
      await exec.execute(item.op);
      await store.delete(item.id);
      outcome.synced++;
    } catch (error) {
      if (exec.isNetworkError(error)) {
        outcome.stoppedOffline = true;
        break;
      }
      await store.put({ ...item, attempts: item.attempts + 1, lastError: messageOf(error) });
      outcome.failed++;
    }
  }

  return outcome;
}
