import { z } from "zod";
import { grocyRequest } from "../client";
import {
  type ShoppingList,
  type ShoppingListItem,
  type ShoppingListItemCreate,
  type ShoppingListItemUpdate,
  shoppingListItemSchema,
  shoppingListSchema,
} from "../schemas/shopping";
import { createdObjectIdSchema, createObject, deleteObject, updateObject } from "./objects";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Shopping list operations (7 endpoint ops + typed object helpers). */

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

/* ---- Typed object helpers over /objects/shopping_list(s) ---- */

/** All shopping lists (Grocy ships at least one default list). */
export function getShoppingLists(): Promise<ShoppingList[]> {
  return grocyRequest(["objects", "shopping_lists"], z.array(shoppingListSchema));
}

/** All shopping list rows across all lists; filter by shopping_list_id client-side. */
export function getShoppingListItems(): Promise<ShoppingListItem[]> {
  return grocyRequest(["objects", "shopping_list"], z.array(shoppingListItemSchema));
}

/** Create a row directly (free-text items with product_id = null). */
export function createShoppingListItem(
  body: ShoppingListItemCreate,
): Promise<z.infer<typeof createdObjectIdSchema>> {
  return grocyRequest(["objects", "shopping_list"], createdObjectIdSchema, { method: "POST", body });
}

/** Partial row update; `done` travels as 0/1 the way Grocy stores it. */
export function updateShoppingListItem(itemId: number, body: ShoppingListItemUpdate): Promise<undefined> {
  return grocyRequest(["objects", "shopping_list", itemId], z.undefined(), { method: "PUT", body });
}

/** Remove a row from its list. */
export function deleteShoppingListItem(itemId: number): Promise<undefined> {
  return grocyRequest(["objects", "shopping_list", itemId], z.undefined(), { method: "DELETE" });
}

/* ---- Shopping list ("purchase") management ---- */

export function createShoppingList(body: { name: string; description?: string }): Promise<z.infer<typeof createdObjectIdSchema>> {
  return createObject("shopping_lists", body);
}

export function updateShoppingList(listId: number, body: { name?: string; description?: string }): Promise<undefined> {
  return updateObject("shopping_lists", listId, body);
}

export function deleteShoppingList(listId: number): Promise<undefined> {
  return deleteObject("shopping_lists", listId);
}
