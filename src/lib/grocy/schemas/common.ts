import { z } from "zod";

/** Shared primitives for Grocy API schemas (verified against demo 4.7.1). */

export const idSchema = z.number().int().positive();

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD expected");

/** Grocy "never expires" marker date. */
export const neverDateSchema = z.literal("1900-01-01");

export const dateTimeSchema = z.string().regex(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

/** Booleans arrive as 0/1 integers. */
export const boolIntSchema = z.union([z.literal(0), z.literal(1)]).transform((v) => v === 1);

export const nullableNumber = z.union([z.number(), z.null()]);

export const nullableString = z.union([z.string(), z.null()]);

export const nullableIsoDate = z.union([isoDateSchema, neverDateSchema, z.null()]);

export const transactionTypeSchema = z.enum([
  "purchase",
  "consume",
  "inventory-correction",
  "transfer",
  "transfer_from",
  "transfer_to",
  "product-opened",
  "self-production",
  "stock-edit",
  "stock-edit-new",
  "stock-edit-removed",
]);

export type TransactionType = z.infer<typeof transactionTypeSchema>;

/** Grocy DB due_type: 1 = best_before, 2 = never, 3 = overdue (products carry 1/2 in practice). */
export const dueTypeDbSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export type DueTypeDb = 1 | 2 | 3;

export const DUE_TYPE = { bestBefore: 1, never: 2, overdue: 3 } as const;
