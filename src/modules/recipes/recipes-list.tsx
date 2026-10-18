"use client";

import { CheckCircle2, ChefHat, ChevronRight, Clock3, Plus, Search, ShoppingCart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { joinRecipeFulfillment } from "./recipes-logic";
import { useRecipeFulfillments, useRecipes } from "./use-recipes";
import { RecipeFormDialog } from "./recipe-form-dialog";
import { formatAmount, formatPrice } from "@/lib/format";
import { useCurrency } from "@/modules/stock/use-stock";
import { EmptyCatalogIllustration } from "@/components/illustrations/illustrations";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Recipe catalog: fulfillment-sorted list with search. */
export function RecipesList({ onOpenRecipe }: { onOpenRecipe: (recipeId: number) => void }) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);

  const { data: recipes, isLoading, isError, error, refetch } = useRecipes();
  const { data: fulfillments } = useRecipeFulfillments();

  const items = useMemo(() => {
    const joined = joinRecipeFulfillment(recipes ?? [], fulfillments ?? []);
    const needle = query.trim().toLowerCase();
    if (needle.length === 0) return joined;
    return joined.filter((item) => item.recipe.name.toLowerCase().includes(needle));
  }, [recipes, fulfillments, query]);

  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription>{error instanceof Error ? error.message : String(error)}</AlertDescription>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => void refetch()}>
          {tCommon("retry")}
        </Button>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("searchPlaceholder")}
            className="pl-9"
            aria-label={t("searchPlaceholder")}
          />
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="mr-1.5 size-4" aria-hidden />
          {t("create")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <EmptyCatalogIllustration className="mx-auto h-28 w-44" />
          <p className="text-sm font-medium">{query.length > 0 ? tCommon("empty") : t("recipesEmpty")}</p>
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {items.map(({ recipe, fulfillment }) => (
            <RecipeCard
              key={recipe.id}
              name={recipe.name}
              servings={recipe.desired_servings}
              fulfillment={fulfillment}
              currency={currency}
              onOpen={() => onOpenRecipe(recipe.id)}
            />
          ))}
        </ul>
      )}

      {formOpen && <RecipeFormDialog recipe={null} onClose={() => setFormOpen(false)} />}
    </div>
  );
}

function RecipeCard({
  name,
  servings,
  fulfillment,
  currency,
  onOpen,
}: {
  name: string;
  servings: number;
  fulfillment: import("@/lib/grocy/schemas/recipes").RecipeFulfillment | undefined;
  currency: string;
  onOpen: () => void;
}) {
  const t = useTranslations("recipes");
  const fulfilled = fulfillment?.need_fulfilled ?? false;
  const withList = fulfillment?.need_fulfilled_with_shopping_list ?? false;
  const missing = fulfillment?.missing_products_count ?? 0;

  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          "group flex w-full flex-col gap-2 rounded-xl border bg-card p-4 text-left transition-colors",
          "hover:bg-muted/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <p className="min-w-0 font-semibold leading-snug">{name}</p>
          <ChevronRight
            className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <ChefHat className="size-3.5" aria-hidden />
            {t("servings", { count: servings })}
          </span>
          {fulfillment !== undefined && fulfillment.calories > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock3 className="size-3.5" aria-hidden />
              {formatAmount(fulfillment.calories)} {t("calories")}
            </span>
          )}
          {fulfillment !== undefined && fulfillment.costs > 0 && (
            <span className="tabular-nums">{formatPrice(fulfillment.costs, currency)}</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {fulfilled ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
              <CheckCircle2 className="size-3.5" aria-hidden />
              {t("canCook")}
            </span>
          ) : withList ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
              <ShoppingCart className="size-3.5" aria-hidden />
              {t("canCookWithList")}
            </span>
          ) : (
            missing > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                {t("missingCount", { count: missing })}
              </span>
            )
          )}
          {fulfilled && fulfillment !== undefined && fulfillment.due_score > 0 && (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
              title={t("dueScoreHint")}
            >
              {t("dueScoreHint")}
            </span>
          )}
        </div>
      </button>
    </li>
  );
}
