import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";

/**
 * Shopping list entities (verified live against demo 4.7.1 — the OpenAPI spec
 * does not describe these rows; see docs/lib/grocy/gotchas.md).
 */

/** One row of /objects/shopping_list. `done` is a native 0/1 column. */
export const shoppingListItemSchema = z.object({
  id: idSchema,
  shopping_list_id: idSchema,
  product_id: nullableNumber,
  note: nullableString,
  amount: z.number(),
  qu_id: nullableNumber,
  done: boolIntSchema,
  row_created_timestamp: dateTimeSchema,
});

export type ShoppingListItem = z.infer<typeof shoppingListItemSchema>;

/** One row of /objects/shopping_lists (the lists themselves). */
export const shoppingListSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
});

export type ShoppingList = z.infer<typeof shoppingListSchema>;

/** Body for creating a free-text (product-less) item via POST /objects/shopping_list. */
export const shoppingListItemCreateSchema = z.object({
  shopping_list_id: idSchema,
  product_id: nullableNumber,
  note: nullableString,
  amount: z.number().min(0),
  qu_id: nullableNumber,
});

export type ShoppingListItemCreate = z.infer<typeof shoppingListItemCreateSchema>;

/** Partial update for PUT /objects/shopping_list/{id} — 0/1 ints, as Grocy stores them. */
export const shoppingListItemUpdateSchema = z.object({
  shopping_list_id: idSchema.optional(),
  product_id: nullableNumber.optional(),
  note: nullableString.optional(),
  amount: z.number().min(0).optional(),
  qu_id: nullableNumber.optional(),
  done: z.union([z.literal(0), z.literal(1)]).optional(),
});

export type ShoppingListItemUpdate = z.infer<typeof shoppingListItemUpdateSchema>;
