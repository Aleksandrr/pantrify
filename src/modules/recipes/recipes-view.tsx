"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { RecipesList } from "./recipes-list";
import { MealPlanTab } from "./meal-plan-tab";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Recipes module: recipe catalog + weekly meal plan (tabs, master-data style). */
export function RecipesView({ onOpenRecipe }: { onOpenRecipe: (recipeId: number) => void }) {
  const t = useTranslations("recipes");
  const [tab, setTab] = useState<"recipes" | "mealPlan">("recipes");
  return (
    <Tabs value={tab} onValueChange={(value) => setTab(value === "mealPlan" ? "mealPlan" : "recipes")}>
      <TabsList>
        <TabsTrigger value="recipes">{t("tabRecipes")}</TabsTrigger>
        <TabsTrigger value="mealPlan">{t("tabMealPlan")}</TabsTrigger>
      </TabsList>
      <TabsContent value="recipes" className="mt-4">
        <RecipesList onOpenRecipe={onOpenRecipe} />
      </TabsContent>
      <TabsContent value="mealPlan" className="mt-4">
        <MealPlanTab onOpenRecipe={onOpenRecipe} />
      </TabsContent>
    </Tabs>
  );
}
