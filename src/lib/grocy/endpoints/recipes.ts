import { z } from "zod";
import { grocyRequest } from "../client";
import { idSchema } from "../schemas/common";
import { recipeFulfillmentSchema } from "../schemas/recipes";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Recipe operations (6). */

/** GET /recipes/fulfillment — stock fulfillment status for all recipes (incl. internal mealplan rows). */
export function getRecipeFulfillments(): Promise<z.infer<typeof recipeFulfillmentSchema>[]> {
  return grocyRequest(["recipes", "fulfillment"], z.array(recipeFulfillmentSchema));
}

/** GET /recipes/{recipeId}/fulfillment. */
export function getRecipeFulfillment(
  recipeId: number,
): Promise<z.infer<typeof recipeFulfillmentSchema>> {
  return grocyRequest(["recipes", recipeId, "fulfillment"], recipeFulfillmentSchema);
}

/**
 * POST /recipes/{recipeId}/consume — remove ingredients from stock (what is in
 * stock; partially stocked ingredients are consumed up to the stocked amount).
 */
export function consumeRecipe(recipeId: number): Promise<undefined> {
  return grocyRequest(["recipes", recipeId, "consume"], z.undefined(), { method: "POST" });
}

/** POST /recipes/{recipeId}/copy. */
export function copyRecipe(recipeId: number): Promise<{ created_object_id: number }> {
  return grocyRequest(["recipes", recipeId, "copy"], z.object({ created_object_id: idSchema }), { method: "POST" });
}

/**
 * POST /recipes/{recipeId}/add-not-fulfilled-products-to-shoppinglist.
 * Grocy hardcodes the target as the DEFAULT shopping list (id 1) and ignores
 * any list id in the body — only `excludedProductIds` is read (verified live
 * against 4.7.1 source and demo).
 */
export function addNotFulfilledProductsToShoppingList(
  recipeId: number,
  options: { excludedProductIds?: number[] } = {},
): Promise<undefined> {
  return grocyRequest(["recipes", recipeId, "add-not-fulfilled-products-to-shoppinglist"], z.undefined(), {
    method: "POST",
    body: options,
  });
}

/** GET /recipes/{recipeId}/printlabel. */
export function printRecipeLabel(recipeId: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["recipes", recipeId, "printlabel"], printResultSchema);
}
