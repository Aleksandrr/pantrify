"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { CheckCircle2, ShoppingCart } from "lucide-react";
import type { Recipe } from "@/lib/grocy/schemas/recipes";
import type { ShoppingList } from "@/lib/grocy/schemas/shopping";
import { useAddMissingToList, useConsumeRecipe } from "./use-recipes";
import { ServingsStepper } from "./recipe-form-dialog";
import type { IngredientRow, MissingAmount } from "./recipes-logic";
import { formatAmount } from "@/lib/format";
import { useQuantityUnits } from "@/modules/stock/use-stock";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** "Cook" confirmation: what will be consumed, with a servings stepper. */
export function CookDialog({
  recipe,
  rows,
  onClose,
}: {
  recipe: Recipe;
  rows: IngredientRow[];
  onClose: () => void;
}) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const mutation = useConsumeRecipe();
  const { data: units } = useQuantityUnits();
  const [servings, setServings] = useState(Math.max(1, Math.round(recipe.desired_servings)));
  const unitName = (unitId: number): string => units?.find((u) => u.id === unitId)?.name ?? "";

  // Rows are built at the recipe's current desired_servings — rescale from there.
  const scale = servings / Math.max(0.001, recipe.desired_servings);
  const consumable = rows.filter((row) => row.willConsume > 0);

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("cookTitle", { name: recipe.name })}</DialogTitle>
          <DialogDescription>{t("cookServingsHint")}</DialogDescription>
        </DialogHeader>

        <ServingsStepper
          value={servings}
          onChange={setServings}
          label={t("desiredServings")}
        />

        <p className="text-sm text-muted-foreground">{t("cookBody")}</p>
        {consumable.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("cookNothing")}</p>
        ) : (
          <ul className="max-h-64 space-y-1.5 overflow-y-auto rounded-lg border p-3 text-sm">
            {consumable.map((row) => {
              const willConsume = row.willConsume * scale;
              return (
                <li key={row.pos.id} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">
                    {row.product.name}
                    {row.pos.note !== null && row.pos.note.length > 0 && (
                      <span className="text-muted-foreground"> · {row.pos.note}</span>
                    )}
                  </span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatAmount(willConsume)} {unitName(row.pos.qu_id)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            disabled={mutation.isPending}
            onClick={() =>
              mutation.mutate({ recipeId: recipe.id, servings, recipeName: recipe.name }, { onSuccess: onClose })
            }
          >
            <CheckCircle2 className="mr-1.5 size-4" aria-hidden />
            {t("cookConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Add missing to shopping list" with a list picker and per-item amounts. */
export function AddMissingDialog({
  recipe,
  missing,
  lists,
  onClose,
}: {
  recipe: Recipe;
  missing: MissingAmount[];
  lists: ShoppingList[];
  onClose: () => void;
}) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const mutation = useAddMissingToList();
  const [listId, setListId] = useState<number>(lists[0]?.id ?? 0);

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addMissingTitle")}</DialogTitle>
          <DialogDescription>{t("addMissingBody", { name: recipe.name })}</DialogDescription>
        </DialogHeader>

        {missing.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("addMissingNothing")}</p>
        ) : (
          <>
            <ul className="max-h-56 space-y-1.5 overflow-y-auto rounded-lg border p-3 text-sm">
              {missing.map((item) => (
                <li key={item.productId} className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate">{item.productName}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">
                    {formatAmount(item.amount)}
                  </span>
                </li>
              ))}
            </ul>
            {lists.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-sm font-medium">{t("addMissingList")}</p>
                <Select value={String(listId)} onValueChange={(value) => setListId(Number(value))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map((list) => (
                      <SelectItem key={list.id} value={String(list.id)}>
                        {list.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </>
        )}

        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
          <Button
            disabled={mutation.isPending || missing.length === 0 || listId === 0}
            onClick={() => mutation.mutate({ listId, items: missing }, { onSuccess: onClose })}
          >
            <ShoppingCart className="mr-1.5 size-4" aria-hidden />
            {t("addMissingConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
