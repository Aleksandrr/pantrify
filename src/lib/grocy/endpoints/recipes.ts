import { z } from "zod";
import { grocyRequest } from "../client";
import { idSchema } from "../schemas/common";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Recipe operations (6). */

/** GET /recipes/fulfillment — stock fulfillment status for all recipes. */
export function getRecipeFulfillments(): Promise<Record<string, unknown>[]> {
  return grocyRequest(["recipes", "fulfillment"], z.array(z.record(z.string(), z.unknown())));
}

/** GET /recipes/{recipeId}/fulfillment. */
export function getRecipeFulfillment(recipeId: number): Promise<Record<string, unknown>> {
  return grocyRequest(["recipes", recipeId, "fulfillment"], z.record(z.string(), z.unknown()));
}

/** POST /recipes/{recipeId}/consume — remove ingredients from stock. */
export function consumeRecipe(recipeId: number): Promise<undefined> {
  return grocyRequest(["recipes", recipeId, "consume"], z.undefined(), { method: "POST" });
}

/** POST /recipes/{recipeId}/copy. */
export function copyRecipe(recipeId: number): Promise<{ created_object_id: number }> {
  return grocyRequest(["recipes", recipeId, "copy"], z.object({ created_object_id: idSchema }), { method: "POST" });
}

/** POST /recipes/{recipeId}/add-not-fulfilled-products-to-shoppinglist. */
export function addNotFulfilledProductsToShoppingList(
  recipeId: number,
  options: { list_id?: number } = {},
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
