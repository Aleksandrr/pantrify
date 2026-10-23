"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChefHat, Pencil, ShoppingCart, Trash2 } from "lucide-react";
import {
  buildIngredientRows,
  computeMissingForList,
  stockByProduct,
  type IngredientRow,
} from "./recipes-logic";
import {
  useRecipeFulfillments,
  useRecipePositions,
  useRecipes,
  useDeleteRecipe,
  useUpdateRecipe,
} from "./use-recipes";
import { AddMissingDialog, CookDialog } from "./recipe-dialogs";
import { RecipeFormDialog, ServingsStepper } from "./recipe-form-dialog";
import { formatAmount, formatPrice } from "@/lib/format";
import { grocyPictureUrl } from "@/lib/grocy/file-url";
import { sanitizeGrocyHtml } from "@/lib/sanitize-html";
import { useCurrency, useProductGroups, useProducts, useQuantityUnits, useStock } from "@/modules/stock/use-stock";
import { useShoppingItems, useShoppingLists } from "@/modules/shopping/use-shopping";
import { settingBoolean, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { useProductConversions } from "@/modules/master-data/use-master-data";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/** Recipe detail: ingredient availability, cook / add-missing, preparation. */
export function RecipeDetail({
  recipeId,
  onBack,
  onOpenProduct,
}: {
  recipeId: number;
  onBack: () => void;
  onOpenProduct: (productId: number) => void;
}) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const { can } = usePermissions();
  const canEditRecipe = can("RECIPES");

  const { data: recipes, isLoading: recipesLoading } = useRecipes();
  const { data: positions, isLoading: positionsLoading } = useRecipePositions();
  const { data: fulfillments } = useRecipeFulfillments();
  const { data: products } = useProducts();
  const { data: units } = useQuantityUnits();
  const { data: stock } = useStock();
  const { data: conversions } = useProductConversions();
  const { data: lists } = useShoppingLists();
  const { data: listItems } = useShoppingItems();
  const { data: productGroups } = useProductGroups();
  const { data: userSettings } = useUserSettings();
  const groupIngredients = settingBoolean(userSettings, "recipe_ingredients_group_by_product_group", false);

  const deleteMutation = useDeleteRecipe();
  const updateMutation = useUpdateRecipe();

  const [dialog, setDialog] = useState<"cook" | "addMissing" | "edit" | "delete" | null>(null);

  const recipe = useMemo(() => recipes?.find((row) => row.id === recipeId), [recipes, recipeId]);
  const fulfillment = useMemo(
    () => fulfillments?.find((row) => row.recipe_id === recipeId),
    [fulfillments, recipeId],
  );
  const recipePositions = useMemo(
    () => (positions ?? []).filter((pos) => pos.recipe_id === recipeId),
    [positions, recipeId],
  );
  const rows: IngredientRow[] = useMemo(() => {
    if (recipe === undefined || products === undefined) return [];
    return buildIngredientRows({
      recipe,
      positions: recipePositions,
      products: new Map(products.map((p) => [p.id, p])),
      stockByProduct: stockByProduct(stock ?? []),
      conversions: conversions ?? [],
    });
  }, [recipe, recipePositions, products, stock, conversions]);

  const missing = useMemo(
    () => computeMissingForList(rows, listItems ?? [], lists?.[0]?.id ?? 0),
    [rows, listItems, lists],
  );

  const unitName = (unitId: number): string => units?.find((u) => u.id === unitId)?.name ?? "";

  if (recipesLoading || positionsLoading) {
    return (
      <div className="space-y-3" aria-busy="true">
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (recipe === undefined) {
    return (
      <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
        <p className="text-sm font-medium">{tCommon("error")}</p>
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft className="mr-1.5 size-4" aria-hidden />
          {tCommon("close")}
        </Button>
      </div>
    );
  }

  const fulfilled = fulfillment?.need_fulfilled ?? false;
  const withList = fulfillment?.need_fulfilled_with_shopping_list ?? false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <Button variant="ghost" size="icon" className="size-9 shrink-0" onClick={onBack} aria-label={tCommon("close")}>
            <ArrowLeft className="size-5" aria-hidden />
          </Button>
          {recipe.picture_file_name !== null && (
            <img
              src={grocyPictureUrl("recipepictures", recipe.picture_file_name, 400)}
              alt={recipe.name}
              className="hidden size-16 shrink-0 rounded-xl border object-cover sm:block"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          )}
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold leading-tight">{recipe.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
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
                <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
                  {t("missingCount", { count: fulfillment?.missing_products_count ?? 0 })}
                </span>
              )}
              {fulfillment !== undefined && fulfillment.prices_incomplete === false && fulfillment.costs > 0 && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {formatPrice(fulfillment.costs, currency)} ·{" "}
                  {formatPrice(fulfillment.costs_per_serving, currency)} {t("perServing")}
                  {fulfillment.calories > 0 && (
                    <>
                      {" · "}
                      {formatAmount(fulfillment.calories)} {t("calories")}
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>
        {canEditRecipe && (
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" className="size-9" onClick={() => setDialog("edit")} aria-label={t("edit")}>
              <Pencil className="size-4" aria-hidden />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="size-9 text-muted-foreground hover:text-destructive"
              onClick={() => setDialog("delete")}
              aria-label={t("delete")}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <ChefHat className="size-5 text-primary" aria-hidden />
        {canEditRecipe ? (
          <ServingsStepper
            value={Math.max(1, Math.round(recipe.desired_servings))}
            onChange={(value) => updateMutation.mutate({ recipeId: recipe.id, recipe: { desired_servings: value } })}
            label={t("desiredServings")}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("desiredServings")}: {Math.max(1, Math.round(recipe.desired_servings))}
          </p>
        )}
        <div className="ml-auto flex flex-wrap gap-2">
          {can("SHOPPINGLIST_ITEMS_ADD") && (
            <Button variant="outline" onClick={() => setDialog("addMissing")}>
              <ShoppingCart className="mr-1.5 size-4" aria-hidden />
              {t("addMissing")}
            </Button>
          )}
          {can("STOCK_CONSUME") && (
            <Button onClick={() => setDialog("cook")}>
              <ChefHat className="mr-1.5 size-4" aria-hidden />
              {t("cook")}
            </Button>
          )}
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border bg-card">
        <h3 className="border-b px-4 py-3 text-sm font-semibold">{t("ingredients")}</h3>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ingredient")}</TableHead>
              <TableHead className="text-right">{t("ingredientAmount")}</TableHead>
              <TableHead className="text-right">{t("inStock")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <IngredientRow
                key={row.pos.id}
                row={row}
                onOpenProduct={onOpenProduct}
                unitName={unitName}
                groupHeader={groupIngredients ? groupOfRow(row, productGroups ?? []) : null}
              />
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={3} className="py-8 text-center text-sm text-muted-foreground">
                  {t("positionsEmpty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>

      {recipe.description !== null && recipe.description.length > 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h3 className="mb-2 text-sm font-semibold">{t("preparation")}</h3>
          {/* The user's own Grocy data, same trust level as the stock Grocy UI;
              sanitized with DOMPurify (RULES.md 7.1, PAT XSS Injection) on top
              of the nonce CSP: on*-handlers, scripts, javascript: URIs and
              inline styles are stripped. */}
          <div
            className="prose prose-sm max-w-none text-sm leading-relaxed [&_h1]:mt-3 [&_h1]:text-base [&_h1]:font-bold [&_li]:ml-4 [&_li]:list-disc [&_p]:my-2"
            dangerouslySetInnerHTML={{ __html: sanitizeGrocyHtml(recipe.description) }}
          />
        </section>
      )}

      {dialog === "cook" && (
        <CookDialog recipe={recipe} rows={rows} onClose={() => setDialog(null)} />
      )}
      {dialog === "addMissing" && (
        <AddMissingDialog
          recipe={recipe}
          missing={missing}
          lists={lists ?? []}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "edit" && (
        <RecipeFormDialog
          recipe={recipe}
          positions={recipePositions}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "delete" && (
        <Dialog open onOpenChange={(open) => (open ? undefined : setDialog(null))}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <AlertTriangle className="size-5 text-destructive" aria-hidden />
                {t("deleteConfirm", { name: recipe.name })}
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">{t("deleteWarning")}</p>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDialog(null)} disabled={deleteMutation.isPending}>
                {tCommon("cancel")}
              </Button>
              <Button
                variant="destructive"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate({ recipeId: recipe.id }, { onSuccess: onBack })}
              >
                {tCommon("remove")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/** Group name for an ingredient row (Grocy: recipe_ingredients_group_by_product_group). */
function groupOfRow(
  row: import("./recipes-logic").IngredientRow,
  groups: ReadonlyArray<{ id: number; name: string }>,
): string | null {
  const groupId = row.product.product_group_id;
  if (groupId === null || groupId === 0) return null;
  return groups.find((group) => group.id === groupId)?.name ?? null;
}

/** One ingredient table row, optionally preceded by a group header row. */
function IngredientRow({
  row,
  onOpenProduct,
  unitName,
  groupHeader,
}: {
  row: import("./recipes-logic").IngredientRow;
  onOpenProduct: (productId: number) => void;
  unitName: (unitId: number) => string;
  groupHeader: string | null;
}) {
  const t = useTranslations("recipes");
  return (
    <>
      {groupHeader !== null && (
        <TableRow className="bg-muted/40 hover:bg-muted/40">
          <TableCell colSpan={3} className="px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {groupHeader}
          </TableCell>
        </TableRow>
      )}
      <TableRow>
        <TableCell className="max-w-64">
          <button
            type="button"
            className="text-left font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            onClick={() => onOpenProduct(row.product.id)}
          >
            {row.product.name}
          </button>
          {row.pos.note !== null && row.pos.note.length > 0 && (
            <p className="truncate text-xs text-muted-foreground">{row.pos.note}</p>
          )}
          {row.pos.only_check_single_unit_in_stock && (
            <p className="text-xs text-muted-foreground">{t("tasteCheck")}</p>
          )}
          {row.pos.not_check_stock_fulfillment && !row.pos.only_check_single_unit_in_stock && (
            <p className="text-xs text-muted-foreground">{t("checkDisabled")}</p>
          )}
        </TableCell>
        <TableCell className="text-right tabular-nums">
          {formatAmount(row.needed)} {unitName(row.pos.qu_id)}
        </TableCell>
        <TableCell
          className={cn(
            "text-right tabular-nums",
            !row.fulfilled && "font-medium text-warning",
          )}
        >
          {row.stockInPosQu === null
            ? t("stockUnknown")
            : `${formatAmount(row.stockInPosQu)} ${unitName(row.pos.qu_id)}`}
        </TableCell>
      </TableRow>
    </>
  );
}
