import { z } from "zod";
import {
  addStockInputSchema,
  consumeStockInputSchema,
  inventoryStockInputSchema,
  openStockInputSchema,
  transferStockInputSchema,
} from "@/lib/grocy/endpoints/stock";

/**
 * Serializable offline mutations. Payloads are zod-validated when they cross
 * the IndexedDB boundary (RULES.md 3.3) and when they leave the queue at sync
 * time, so a corrupted row can never reach the Grocy API unvalidated.
 *
 * Shopping rows are referenced by list + product/note instead of row id:
 * offline-created rows only get their real id from the server at sync time.
 */
export const queueOpSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("stock.add"),
    productId: z.number().int().positive(),
    input: addStockInputSchema,
  }),
  z.object({
    kind: z.literal("stock.consume"),
    productId: z.number().int().positive(),
    input: consumeStockInputSchema,
  }),
  z.object({
    kind: z.literal("stock.inventory"),
    productId: z.number().int().positive(),
    input: inventoryStockInputSchema,
  }),
  z.object({
    kind: z.literal("stock.open"),
    productId: z.number().int().positive(),
    input: openStockInputSchema,
  }),
  z.object({
    kind: z.literal("stock.transfer"),
    productId: z.number().int().positive(),
    input: transferStockInputSchema,
  }),
  z.object({
    kind: z.literal("shopping.add"),
    listId: z.number().int().positive(),
    productId: z.number().int().positive().nullable(),
    amount: z.number().positive(),
    quId: z.number().int().positive().nullable(),
    note: z.string().max(500).nullable(),
  }),
  z.object({
    kind: z.literal("shopping.setDone"),
    listId: z.number().int().positive(),
    productId: z.number().int().positive().nullable(),
    note: z.string().max(500).nullable(),
    done: z.boolean(),
  }),
  z.object({
    kind: z.literal("shopping.remove"),
    listId: z.number().int().positive(),
    productId: z.number().int().positive().nullable(),
    note: z.string().max(500).nullable(),
  }),
  z.object({
    kind: z.literal("shopping.setAmount"),
    listId: z.number().int().positive(),
    productId: z.number().int().positive().nullable(),
    note: z.string().max(500).nullable(),
    amount: z.number().min(0),
  }),
  z.object({
    kind: z.literal("shopping.clearDone"),
    listId: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal("shopping.addMissing"),
    listId: z.number().int().positive(),
  }),
  z.object({
    kind: z.literal("recipe.consume"),
    recipeId: z.number().int().positive(),
    /** Grocy consumes based on desired_servings — sync it before consuming when set. */
    servings: z.number().positive(),
  }),
  z.object({
    kind: z.literal("chore.execute"),
    choreId: z.number().int().positive(),
    /** When the user actually did it (captured at click time, DB format). */
    trackedTime: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
    skipped: z.boolean(),
  }),
  z.object({
    kind: z.literal("battery.charge"),
    batteryId: z.number().int().positive(),
    trackedTime: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  }),
  z.object({
    kind: z.literal("task.complete"),
    taskId: z.number().int().positive(),
    doneTime: z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/),
  }),
  z.object({
    kind: z.literal("task.undo"),
    taskId: z.number().int().positive(),
  }),
]);

export type QueueOp = z.infer<typeof queueOpSchema>;
export type QueueOpKind = QueueOp["kind"];

export const queueItemSchema = z.object({
  id: z.string().min(1),
  createdAt: z.number().int().nonnegative(),
  op: queueOpSchema,
  productName: z.string().nullable(),
  attempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
});

export type QueueItem = z.infer<typeof queueItemSchema>;

/** Outcome of one full sync pass over the queue. */
export interface SyncOutcome {
  synced: number;
  /** Server rejected the operation — item stays in the queue for manual retry/discard. */
  failed: number;
  /** Corrupted rows dropped defensively. */
  discarded: number;
  /** Network dropped mid-sync — remaining items stay queued. */
  stoppedOffline: boolean;
}
