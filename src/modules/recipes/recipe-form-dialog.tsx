"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Minus, Plus, Trash2 } from "lucide-react";
import type { Recipe, RecipePos } from "@/lib/grocy/schemas/recipes";
import type { Product } from "@/lib/grocy/schemas/product";
import { useCreateRecipe, useSaveRecipePositions, useUpdateRecipe } from "./use-recipes";
import { useQuantityUnits } from "@/modules/stock/use-stock";
import { useProducts } from "@/modules/stock/use-stock";
import { ProductPicker } from "@/modules/shopping/product-picker";
import { PictureField } from "@/modules/master-data/picture-field";
import type { PictureChange } from "@/lib/grocy/pictures";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

interface PositionDraft {
  key: number;
  productId: number | null;
  productName: string;
  quId: number | null;
  amount: number;
  note: string;
}

const formSchema = z.object({
  name: z.string().min(1).max(255),
  baseServings: z.number().int().min(1).max(999),
  description: z.string().max(20_000),
});
type FormValues = z.infer<typeof formSchema>;

let nextDraftKey = 1;

/** Create/edit recipe: meta + full ingredient set (replaced atomically). */
export function RecipeFormDialog({
  recipe,
  positions = [],
  onClose,
}: {
  recipe: Recipe | null;
  positions?: RecipePos[];
  onClose: () => void;
}) {
  const t = useTranslations("recipes");
  const tCommon = useTranslations("common");
  const { data: products } = useProducts();
  const { data: units } = useQuantityUnits();
  const createMutation = useCreateRecipe();
  const updateMutation = useUpdateRecipe();
  const savePositions = useSaveRecipePositions();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: recipe?.name ?? "",
      baseServings: recipe?.base_servings ?? 2,
      description: recipe?.description ?? "",
    },
  });

  const [drafts, setDrafts] = useState<PositionDraft[]>(() =>
    positions.map((pos) => ({
      key: nextDraftKey++,
      productId: pos.product_id,
      productName: products?.find((p) => p.id === pos.product_id)?.name ?? `#${pos.product_id}`,
      quId: pos.qu_id,
      amount: pos.amount,
      note: pos.note ?? "",
    })),
  );
  const [positionError, setPositionError] = useState<string | null>(null);
  const [picture, setPicture] = useState<PictureChange>({ mode: "keep" });

  const productById = useMemo(() => new Map((products ?? []).map((p) => [p.id, p])), [products]);
  const unitName = (unitId: number | null): string => {
    if (unitId === null) return "";
    return units?.find((u) => u.id === unitId)?.name ?? "";
  };

  const addDraft = (): void => {
    setDrafts((rows) => [...rows, { key: nextDraftKey++, productId: null, productName: "", quId: null, amount: 1, note: "" }]);
  };

  const patchDraft = (key: number, patch: Partial<PositionDraft>): void => {
    setDrafts((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeDraft = (key: number): void => {
    setDrafts((rows) => rows.filter((row) => row.key !== key));
  };

  const onPickProduct = (key: number, product: Product | null): void => {
    patchDraft(key, {
      productId: product?.id ?? null,
      productName: product?.name ?? "",
      // Ingredient quantities default to the product's stock unit.
      quId: product?.qu_id_stock ?? null,
    });
  };

  const onSubmit = (values: FormValues): void => {
    if (drafts.length === 0 || drafts.some((row) => row.productId === null)) {
      setPositionError(t("positionRequired"));
      return;
    }
    setPositionError(null);
    const body = {
      name: values.name,
      description: values.description.length > 0 ? values.description : null,
      base_servings: values.baseServings,
    };
    const positionBodies = drafts.map((row) => ({
      product_id: row.productId as number,
      amount: row.amount > 0 ? row.amount : 1,
      qu_id: row.quId ?? (productById.get(row.productId as number)?.qu_id_stock as number),
      note: row.note.length > 0 ? row.note : null,
    }));
    if (recipe === null) {
      createMutation.mutate(
        { recipe: body, positions: positionBodies, picture },
        { onSuccess: onClose, onError: () => undefined },
      );
    } else {
      updateMutation.mutate(
        { recipeId: recipe.id, recipe: body, picture },
        {
          onSuccess: () => {
            savePositions.mutate(
              { recipeId: recipe.id, positions: positionBodies },
              { onSuccess: onClose, onError: () => undefined },
            );
          },
          onError: () => undefined,
        },
      );
    }
  };

  const busy = createMutation.isPending || updateMutation.isPending || savePositions.isPending;

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{recipe === null ? t("create") : `${t("edit")} — ${recipe.name}`}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("name")}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t("namePlaceholder")} />
                  </FormControl>
                  <FormMessage>{t("nameRequired")}</FormMessage>
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="baseServings"
              render={({ field }) => (
                <FormItem className="max-w-40">
                  <FormLabel>{t("baseServings")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      max={999}
                      {...field}
                      onChange={(event) => field.onChange(Number(event.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("description")}</FormLabel>
                  <FormControl>
                    <Textarea rows={4} {...field} placeholder={t("descriptionPlaceholder")} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <PictureField
              group="recipepictures"
              currentFileName={recipe?.picture_file_name ?? null}
              change={picture}
              onPick={setPicture}
              disabled={busy}
              alt={recipe?.name ?? t("create")}
            />

            <div className="space-y-2">
              <p className="text-sm font-medium">{t("positions")}</p>
              {drafts.length === 0 && <p className="text-sm text-muted-foreground">{t("positionsEmpty")}</p>}
              <ul className="space-y-2">
                {drafts.map((row) => (
                  <li key={row.key} className="rounded-lg border p-3">
                    <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-center">
                      <ProductPicker
                        products={products ?? []}
                        value={productById.get(row.productId ?? -1) ?? null}
                        onSelect={(product) => onPickProduct(row.key, product)}
                        placeholder={t("ingredient")}
                      />
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="any"
                          value={row.amount}
                          onChange={(event) => patchDraft(row.key, { amount: Number(event.target.value) })}
                          className="w-24 tabular-nums"
                          aria-label={t("positionAmount")}
                        />
                        <span className="w-10 shrink-0 text-xs text-muted-foreground">{unitName(row.quId)}</span>
                      </div>
                      <Input
                        value={row.note}
                        onChange={(event) => patchDraft(row.key, { note: event.target.value })}
                        placeholder={t("positionNote")}
                        className="sm:w-40"
                        aria-label={t("positionNote")}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-8 text-muted-foreground hover:text-destructive"
                        onClick={() => removeDraft(row.key)}
                        aria-label={tCommon("remove")}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
              {positionError !== null && <p className="text-sm text-destructive">{positionError}</p>}
              <Button type="button" variant="outline" size="sm" onClick={addDraft}>
                <Plus className="mr-1.5 size-4" aria-hidden />
                {t("addPosition")}
              </Button>
            </div>

            <DialogFooter className="gap-2">
              <Button type="button" variant="ghost" onClick={onClose}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={busy}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** Small stepper used by the cook dialog for servings. */
export function ServingsStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const t = useTranslations("recipes");
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`${t("desiredServings")}: −`}
      >
        <Minus className="size-4" aria-hidden />
      </Button>
      <span className={cn("min-w-16 text-center text-sm font-medium tabular-nums")}>
        {t("servings", { count: value })}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="size-8"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`${t("desiredServings")}: +`}
      >
        <Plus className="size-4" aria-hidden />
      </Button>
    </div>
  );
}
