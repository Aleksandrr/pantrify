import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, isoDateSchema, nullableNumber, nullableString } from "./common";

/**
 * Recipe entities (verified live against demo 4.7.1 — the OpenAPI spec does
 * not describe these rows; see docs/lib/grocy/gotchas.md).
 *
 * Gotchas baked into the schemas:
 * - /objects/recipes also returns Grocy-internal meal plan helper recipes
 *   ("mealplan-shadow" / "mealplan-week" / "mealplan-day") with negative ids;
 *   only type === "normal" rows are real recipes.
 * - The fulfillment "id" field is the resolved-table row id (often 1) and
 *   carries no meaning — use recipe_id to join.
 */

export const RECIPE_TYPE_NORMAL = "normal" as const;

/** One row of /objects/recipes. ids can be NEGATIVE: Grocy's internal
 *  mealplan-shadow/week/day helper rows use them — filter by type instead. */
export const recipeSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
  picture_file_name: nullableString,
  base_servings: z.number(),
  desired_servings: z.number(),
  not_check_shoppinglist: boolIntSchema,
  type: z.enum(["normal", "mealplan-shadow", "mealplan-week", "mealplan-day"]),
  product_id: nullableNumber,
});

export type Recipe = z.infer<typeof recipeSchema>;

/** One row of /objects/recipes_pos (note the trailing "s" — "recipe_pos" does not exist). */
export const recipePosSchema = z.object({
  id: idSchema,
  recipe_id: idSchema,
  product_id: idSchema,
  amount: z.number(),
  note: nullableString,
  qu_id: idSchema,
  only_check_single_unit_in_stock: boolIntSchema,
  ingredient_group: nullableString,
  not_check_stock_fulfillment: boolIntSchema,
  row_created_timestamp: dateTimeSchema,
  variable_amount: nullableString,
  price_factor: z.number(),
  round_up: boolIntSchema,
});

export type RecipePos = z.infer<typeof recipePosSchema>;

/** One row of /recipes/fulfillment (and /recipes/{id}/fulfillment). */
export const recipeFulfillmentSchema = z.object({
  id: z.number(),
  recipe_id: z.number().int(),
  need_fulfilled: boolIntSchema,
  need_fulfilled_with_shopping_list: boolIntSchema,
  missing_products_count: z.number(),
  costs: z.number(),
  costs_per_serving: z.number(),
  calories: z.number(),
  due_score: z.number(),
  product_names_comma_separated: nullableString,
  prices_incomplete: boolIntSchema,
});

export type RecipeFulfillment = z.infer<typeof recipeFulfillmentSchema>;

/** Meal plan entry types (Grocy supports exactly these three). */
export const mealPlanEntryTypeSchema = z.enum(["recipe", "product", "note"]);
export type MealPlanEntryType = z.infer<typeof mealPlanEntryTypeSchema>;

/** One row of /objects/meal_plan. section_id -1 = "no section". */
export const mealPlanEntrySchema = z.object({
  id: idSchema,
  day: isoDateSchema,
  type: mealPlanEntryTypeSchema,
  recipe_id: nullableNumber,
  recipe_servings: z.number(),
  note: nullableString,
  product_id: nullableNumber,
  product_amount: z.number(),
  product_qu_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  done: boolIntSchema,
  section_id: z.number().int(),
});

export type MealPlanEntry = z.infer<typeof mealPlanEntrySchema>;

/** One row of /objects/meal_plan_sections. The id -1 row (name null) is Grocy's fallback. */
export const mealPlanSectionSchema = z.object({
  id: z.number().int(),
  name: nullableString,
  sort_number: z.number(),
  row_created_timestamp: dateTimeSchema,
  time_info: nullableString,
});

export type MealPlanSection = z.infer<typeof mealPlanSectionSchema>;

/** Body for POST /objects/recipes_pos. recipe_id is optional here — the
 *  module hooks inject it (a new recipe only gets its id after creation). */
export const recipePosCreateSchema = z.object({
  recipe_id: idSchema.optional(),
  product_id: idSchema,
  amount: z.number().positive(),
  qu_id: idSchema,
  note: nullableString.optional(),
  ingredient_group: nullableString.optional(),
  only_check_single_unit_in_stock: z.union([z.literal(0), z.literal(1)]).optional(),
  not_check_stock_fulfillment: z.union([z.literal(0), z.literal(1)]).optional(),
  variable_amount: nullableString.optional(),
  price_factor: z.number().positive().optional(),
  round_up: z.union([z.literal(0), z.literal(1)]).optional(),
});

export type RecipePosCreate = z.infer<typeof recipePosCreateSchema>;

/** Partial update for PUT /objects/recipes_pos/{id}. */
export const recipePosUpdateSchema = recipePosCreateSchema.partial().omit({ recipe_id: true });

export type RecipePosUpdate = z.infer<typeof recipePosUpdateSchema>;

/** Body for POST /objects/recipes. */
export const recipeCreateSchema = z.object({
  name: z.string().min(1).max(255),
  description: nullableString.optional(),
  base_servings: z.number().int().positive().optional(),
  not_check_shoppinglist: z.union([z.literal(0), z.literal(1)]).optional(),
  product_id: nullableNumber.optional(),
});

export type RecipeCreate = z.infer<typeof recipeCreateSchema>;

/** Partial update for PUT /objects/recipes/{id} (incl. desired_servings scaling). */
export const recipeUpdateSchema = recipeCreateSchema.partial().extend({
  desired_servings: z.number().positive().optional(),
});

export type RecipeUpdate = z.infer<typeof recipeUpdateSchema>;

/** Body for POST /objects/meal_plan. */
export const mealPlanEntryCreateSchema = z.object({
  day: isoDateSchema,
  type: mealPlanEntryTypeSchema,
  recipe_id: nullableNumber.optional(),
  recipe_servings: z.number().positive().optional(),
  note: nullableString.optional(),
  product_id: nullableNumber.optional(),
  product_amount: z.number().min(0).optional(),
  product_qu_id: nullableNumber.optional(),
  section_id: z.number().int().optional(),
});

export type MealPlanEntryCreate = z.infer<typeof mealPlanEntryCreateSchema>;

/** Partial update for PUT /objects/meal_plan/{id}. */
export const mealPlanEntryUpdateSchema = mealPlanEntryCreateSchema.partial().extend({
  done: z.union([z.literal(0), z.literal(1)]).optional(),
});

export type MealPlanEntryUpdate = z.infer<typeof mealPlanEntryUpdateSchema>;
