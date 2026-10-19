"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  type MealPlanEntryCreate,
  type MealPlanEntryUpdate,
  type RecipeCreate,
  type RecipePosCreate,
  type RecipePosUpdate,
  type RecipeUpdate,
  consumeRecipe,
  createObject,
  deleteObject,
  getMealPlanEntries,
  getMealPlanSections,
  getRecipeFulfillments,
  getRecipePositions,
  getRecipes,
  updateObject,
} from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { pictureColumnValue, syncPictureFile, type PictureChange } from "@/lib/grocy/pictures";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
import type { MissingAmount } from "./recipes-logic";
import type { QueueOp } from "@/modules/offline/queue-types";
import { addProductToShoppingList, getShoppingListItems, updateShoppingListItem } from "@/lib/grocy/endpoints/shoppinglist";
import { resolveShoppingRow } from "@/modules/shopping/shopping-logic";

/** Read hooks. */

export function useRecipes() {
  return useQuery({ queryKey: grocyKeys.recipes, queryFn: getRecipes, staleTime: 60_000 });
}

export function useRecipePositions() {
  return useQuery({ queryKey: grocyKeys.recipePositions, queryFn: getRecipePositions });
}

export function useRecipeFulfillments() {
  return useQuery({ queryKey: grocyKeys.recipeFulfillments, queryFn: getRecipeFulfillments });
}

export function useMealPlanEntries() {
  return useQuery({ queryKey: grocyKeys.mealPlan, queryFn: getMealPlanEntries });
}

export function useMealPlanSections() {
  return useQuery({ queryKey: grocyKeys.mealPlanSections, queryFn: getMealPlanSections, staleTime: 60_000 });
}

/** Base for online-only structural mutations (recipe/meal plan rows). */
function useRecipeMutationBase() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  const invalidateRecipeMeta = (): void => {
    void queryClient.invalidateQueries({ queryKey: grocyKeys.recipes });
    void queryClient.invalidateQueries({ queryKey: grocyKeys.recipeFulfillments });
  };
  const invalidateMealPlan = (): void => {
    void queryClient.invalidateQueries({ queryKey: grocyKeys.mealPlan });
  };

  return {
    invalidateRecipeMeta,
    invalidateMealPlan,
    onError(error: unknown): void {
      toast.error(translateGrocyError(error, tCommon));
    },
  };
}

/** Cook a recipe: sync desired_servings, then consume (offline-capable). */
export function useConsumeRecipe() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { recipeId: number; servings: number; recipeName: string }): Promise<"synced" | "queued"> => {
      const op: QueueOp = { kind: "recipe.consume", recipeId: vars.recipeId, servings: vars.servings };
      const outcome = await run({
        op,
        productName: vars.recipeName,
        execute: async () => {
          await updateObject("recipes", vars.recipeId, { desired_servings: vars.servings });
          await consumeRecipe(vars.recipeId);
        },
      });
      return outcome.status === "queued" ? "queued" : "synced";
    },
    onSuccess: (status) => {
      if (status === "queued") toast.info(tCommon("queuedOffline"));
      // Stock, fulfillment and (auto-add below min stock) shopping rows all change.
      void queryClient.invalidateQueries({ queryKey: ["grocy"] });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/**
 * Add computed missing ingredients to a chosen shopping list (offline-capable,
 * merged with existing rows by the queue executor, mirroring shopping.add).
 */
export function useAddMissingToList() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: {
      listId: number;
      items: MissingAmount[];
    }): Promise<"synced" | "queued"> => {
      let queued = false;
      for (const item of vars.items) {
        const op: QueueOp = {
          kind: "shopping.add",
          listId: vars.listId,
          productId: item.productId,
          amount: item.amount,
          quId: item.quId,
          note: null,
        };
        const outcome = await run({
          op,
          productName: item.productName,
          // Merge with an existing row for the same product, like the executor does.
          execute: async () => {
            const items = await getShoppingListItems();
            const existing = resolveShoppingRow(items, {
              listId: vars.listId,
              productId: item.productId,
              note: null,
            });
            if (existing !== null) {
              await updateShoppingListItem(existing.id, { amount: existing.amount + item.amount });
            } else {
              await addProductToShoppingList({
                list_id: vars.listId,
                product_id: item.productId,
                amount: item.amount,
                qu_id: item.quId,
              });
            }
          },
        });
        if (outcome.status === "queued") queued = true;
      }
      return queued ? "queued" : "synced";
    },
    onSuccess: (status) => {
      if (status === "queued") toast.info(tCommon("queuedOffline"));
      void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingItems });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/* ---- Recipe CRUD (online-only, like master data). ---- */

export function useCreateRecipe() {
  const base = useRecipeMutationBase();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: {
      recipe: RecipeCreate;
      positions: RecipePosCreate[];
      picture?: PictureChange;
    }) => {
      const picture = vars.picture ?? { mode: "keep" as const };
      const columnValue = pictureColumnValue(picture);
      const body = columnValue !== undefined ? { ...vars.recipe, picture_file_name: columnValue } : vars.recipe;
      const created = await createObject("recipes", body);
      for (const pos of vars.positions) {
        await createObject("recipes_pos", { ...pos, recipe_id: created.created_object_id });
      }
      await syncPictureFile("recipepictures", picture);
      return created.created_object_id;
    },
    onSuccess: () => {
      base.invalidateRecipeMeta();
      void queryClient.invalidateQueries({ queryKey: grocyKeys.recipePositions });
    },
    onError: base.onError,
  });
}

export function useUpdateRecipe() {
  const base = useRecipeMutationBase();
  return useMutation({
    mutationFn: async (vars: { recipeId: number; recipe: RecipeUpdate; picture?: PictureChange }) => {
      const picture = vars.picture ?? { mode: "keep" as const };
      const columnValue = pictureColumnValue(picture);
      const body = columnValue !== undefined ? { ...vars.recipe, picture_file_name: columnValue } : vars.recipe;
      await updateObject("recipes", vars.recipeId, body);
      await syncPictureFile("recipepictures", picture);
    },
    onSuccess: () => base.invalidateRecipeMeta(),
    onError: base.onError,
  });
}

export function useDeleteRecipe() {
  const base = useRecipeMutationBase();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { recipeId: number }) => {
      // Positions first: after the recipe row is gone Grocy may cascade them.
      const positions = await getRecipePositions();
      for (const pos of positions.filter((row) => row.recipe_id === vars.recipeId)) {
        await deleteObject("recipes_pos", pos.id);
      }
      await deleteObject("recipes", vars.recipeId);
    },
    onSuccess: () => {
      base.invalidateRecipeMeta();
      void queryClient.invalidateQueries({ queryKey: grocyKeys.recipePositions });
      void queryClient.invalidateQueries({ queryKey: grocyKeys.mealPlan });
    },
    onError: base.onError,
  });
}

export function useSaveRecipePositions() {
  const base = useRecipeMutationBase();
  const queryClient = useQueryClient();
  return useMutation({
    /** Replaces the full position set of a recipe with the given rows. */
    mutationFn: async (vars: { recipeId: number; positions: RecipePosCreate[] }) => {
      const current = (await getRecipePositions()).filter((row) => row.recipe_id === vars.recipeId);
      for (const row of current) await deleteObject("recipes_pos", row.id);
      for (const pos of vars.positions) {
        await createObject("recipes_pos", { ...pos, recipe_id: vars.recipeId });
      }
    },
    onSuccess: () => {
      base.invalidateRecipeMeta();
      void queryClient.invalidateQueries({ queryKey: grocyKeys.recipePositions });
    },
    onError: base.onError,
  });
}

export function useUpdateRecipePosition() {
  const base = useRecipeMutationBase();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { posId: number; pos: RecipePosUpdate }) =>
      updateObject("recipes_pos", vars.posId, vars.pos),
    onSuccess: () => {
      base.invalidateRecipeMeta();
      void queryClient.invalidateQueries({ queryKey: grocyKeys.recipePositions });
    },
    onError: base.onError,
  });
}

/* ---- Meal plan CRUD (online-only). ---- */

export function useCreateMealPlanEntry() {
  const base = useRecipeMutationBase();
  return useMutation({
    mutationFn: (vars: { entry: MealPlanEntryCreate }) => createObject("meal_plan", vars.entry),
    onSuccess: () => base.invalidateMealPlan(),
    onError: base.onError,
  });
}

export function useUpdateMealPlanEntry() {
  const base = useRecipeMutationBase();
  return useMutation({
    mutationFn: (vars: { entryId: number; entry: MealPlanEntryUpdate }) =>
      updateObject("meal_plan", vars.entryId, vars.entry),
    onSuccess: () => base.invalidateMealPlan(),
    onError: base.onError,
  });
}

export function useDeleteMealPlanEntry() {
  const base = useRecipeMutationBase();
  return useMutation({
    mutationFn: (vars: { entryId: number }) => deleteObject("meal_plan", vars.entryId),
    onSuccess: () => base.invalidateMealPlan(),
    onError: base.onError,
  });
}
