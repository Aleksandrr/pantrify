import { z } from "zod";
import { grocyRequest } from "../client";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Shopping list operations (7, incl. thermal print). */

interface ListIdInput {
  list_id?: number;
}

export function addProductToShoppingList(
  input: ListIdInput & {
    product_id: number;
    amount?: number;
    qu_id?: number;
    note?: string;
    done?: boolean;
  },
): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "add-product"], z.undefined(), { method: "POST", body: input });
}

export function removeProductFromShoppingList(
  input: ListIdInput & {
    product_id: number;
    amount?: number;
    qu_id?: number;
  },
): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "remove-product"], z.undefined(), { method: "POST", body: input });
}

export function clearShoppingList(input: ListIdInput & { done_only?: boolean }): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "clear"], z.undefined(), { method: "POST", body: input });
}

export function addMissingProductsToShoppingList(input: ListIdInput): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "add-missing-products"], z.undefined(), { method: "POST", body: input });
}

export function addExpiredProductsToShoppingList(input: ListIdInput): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "add-expired-products"], z.undefined(), { method: "POST", body: input });
}

export function addOverdueProductsToShoppingList(input: ListIdInput): Promise<undefined> {
  return grocyRequest(["stock", "shoppinglist", "add-overdue-products"], z.undefined(), { method: "POST", body: input });
}

/** GET /print/shoppinglist/thermal — print via configured thermal printer. */
export function printShoppingListThermal(listId?: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["print", "shoppinglist", "thermal"], printResultSchema, {
    query: { list_id: listId },
  });
}
