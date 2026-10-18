import { z } from "zod";
import { grocyRequest } from "../client";
import { equipmentSchema } from "../schemas/household";
import {
  locationSchema,
  productBarcodeSchema,
  productGroupSchema,
  productSchema,
  quantityUnitSchema,
  storeSchema,
} from "../schemas/product";
import {
  mealPlanEntrySchema,
  mealPlanSectionSchema,
  recipePosSchema,
  recipeSchema,
} from "../schemas/recipes";
import { stockLogEntrySchema } from "../schemas/stock";

/**
 * Generic entity interactions (7 operations): /objects/{entity} and /userfields.
 * Entity-specific wrappers below use the same generic core with typed schemas.
 */

export type EntityName =
  | "products"
  | "locations"
  | "quantity_units"
  | "quantity_unit_conversions"
  | "product_groups"
  | "product_barcodes"
  | "shopping_list"
  | "shopping_lists"
  | "shopping_locations"
  | "stock_log"
  | "stock_entries"
  | "chores"
  | "chores_log"
  | "batteries"
  | "battery_charge_cycles"
  | "equipment"
  | "tasks"
  | "task_categories"
  | "recipes"
  | "recipes_pos"
  | "recipe_nesting"
  | "meal_plan"
  | "meal_plan_sections"
  | "users"
  | "api_keys"
  | "userfields"
  | "userentities"
  | "userobjects";

/** Grocy serializes this as a JSON *string* (verified live: {"created_object_id":"46"}). */
export const createdObjectIdSchema = z.object({
  created_object_id: z.coerce.number().int().positive(),
});

export function getObjects<T>(entity: EntityName, schema: z.ZodType<T[]>): Promise<T[]> {
  return grocyRequest(["objects", entity], schema);
}

export function createObject<T extends object>(
  entity: EntityName,
  body: T,
): Promise<z.infer<typeof createdObjectIdSchema>> {
  return grocyRequest(["objects", entity], createdObjectIdSchema, { method: "POST", body });
}

export function getObject<T>(entity: EntityName, objectId: number | string, schema: z.ZodType<T>): Promise<T> {
  return grocyRequest(["objects", entity, objectId], schema);
}

export function updateObject<T extends object>(
  entity: EntityName,
  objectId: number | string,
  body: T,
): Promise<undefined> {
  return grocyRequest(["objects", entity, objectId], z.undefined(), { method: "PUT", body });
}

export function deleteObject(entity: EntityName, objectId: number | string): Promise<undefined> {
  return grocyRequest(["objects", entity, objectId], z.undefined(), { method: "DELETE" });
}

/** /userfields/{entity}/{objectId} — key/value pairs of custom fields.
 *  `entity` is a free string: built-in names ("products") or
 *  "userentity-{name}" for custom entities, so no EntityName union here. */
const userfieldsSchema = z.record(z.string(), z.unknown());

export function getUserfieldValues(entity: string, objectId: number | string): Promise<Record<string, unknown>> {
  return grocyRequest(["userfields", entity, objectId], userfieldsSchema);
}

export function setUserfieldValues(
  entity: string,
  objectId: number | string,
  values: Record<string, unknown>,
): Promise<undefined> {
  return grocyRequest(["userfields", entity, objectId], z.undefined(), { method: "PUT", body: values });
}

/** Typed helpers over the generic core. */
export function getProducts(): Promise<z.infer<typeof productSchema>[]> {
  return getObjects("products", z.array(productSchema));
}

export function getLocations(): Promise<z.infer<typeof locationSchema>[]> {
  return getObjects("locations", z.array(locationSchema));
}

export function getQuantityUnits(): Promise<z.infer<typeof quantityUnitSchema>[]> {
  return getObjects("quantity_units", z.array(quantityUnitSchema));
}

export function getProductGroups(): Promise<z.infer<typeof productGroupSchema>[]> {
  return getObjects("product_groups", z.array(productGroupSchema));
}

/** Grocy's internal entity name for stores is "shopping_locations". */
export function getStores(): Promise<z.infer<typeof storeSchema>[]> {
  return getObjects("shopping_locations", z.array(storeSchema));
}

export function getProductBarcodes(): Promise<z.infer<typeof productBarcodeSchema>[]> {
  return getObjects("product_barcodes", z.array(productBarcodeSchema));
}

/** Stock journal: the full stock_log table (client-side filtered/sorted). */
export function getStockLog(): Promise<z.infer<typeof stockLogEntrySchema>[]> {
  return getObjects("stock_log", z.array(stockLogEntrySchema));
}

/** Real recipes only — /objects/recipes also returns Grocy's internal
 *  mealplan-shadow/week/day helper rows with negative ids. */
export function getRecipes(): Promise<z.infer<typeof recipeSchema>[]> {
  return getObjects("recipes", z.array(recipeSchema));
}

/** Recipe ingredient rows. The entity is "recipes_pos" (trailing s) —
 *  "recipe_pos" does not exist (verified live, 4.7.1). */
export function getRecipePositions(): Promise<z.infer<typeof recipePosSchema>[]> {
  return getObjects("recipes_pos", z.array(recipePosSchema));
}

export function getMealPlanEntries(): Promise<z.infer<typeof mealPlanEntrySchema>[]> {
  return getObjects("meal_plan", z.array(mealPlanEntrySchema));
}

export function getMealPlanSections(): Promise<z.infer<typeof mealPlanSectionSchema>[]> {
  return getObjects("meal_plan_sections", z.array(mealPlanSectionSchema));
}

/** Equipment (household): manuals are served via /files/equipmentmanuals. */
export function getEquipment(): Promise<z.infer<typeof equipmentSchema>[]> {
  return getObjects("equipment", z.array(equipmentSchema));
}

export function createEquipment(body: Record<string, unknown>): Promise<z.infer<typeof createdObjectIdSchema>> {
  return createObject("equipment", body);
}

export function updateEquipment(equipmentId: number, body: Record<string, unknown>): Promise<undefined> {
  return updateObject("equipment", equipmentId, body);
}
