"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertTriangle } from "lucide-react";
import type { Location, Product, ProductGroup, QuantityUnit, Store } from "@/lib/grocy/schemas/product";
import {
  type ProductFormValues,
  type SimpleEntityKind,
  type SimpleEntityValues,
  useSaveProduct,
  useSaveSimpleEntity,
} from "./use-master-data";
import { useEntityUserfieldValues, useEntityUserfields } from "./use-custom-data";
import { UserfieldSection } from "./userfield-controls";
import { PictureField } from "./picture-field";
import type { PictureChange } from "@/lib/grocy/pictures";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function DeleteConfirmDialog({
  name,
  onConfirm,
  onClose,
  busy,
  title,
  hint,
}: {
  name: string;
  onConfirm: () => void;
  onClose: () => void;
  busy: boolean;
  /** Optional override for the dialog title (entity deletion is heavier). */
  title?: string | undefined;
  /** Optional extra warning line shown under the generic one. */
  hint?: string | undefined;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" aria-hidden />
            {title ?? t("deleteConfirm", { name })}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t("deleteWarning")}</p>
        {hint !== undefined && <p className="text-sm text-muted-foreground">{hint}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" variant="destructive" onClick={onConfirm} disabled={busy}>
            {tCommon("remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const simpleSchema = z.object({
  name: z.string().min(1),
  namePlural: z.string(),
  isFreezer: z.boolean(),
});
type SimpleForm = z.infer<typeof simpleSchema>;

export function SimpleEntityDialog({
  kind,
  entity,
  onClose,
}: {
  kind: SimpleEntityKind;
  entity: Location | Store | ProductGroup | QuantityUnit | null;
  onClose: () => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const save = useSaveSimpleEntity(kind);

  const form = useForm<SimpleForm>({
    resolver: zodResolver(simpleSchema),
    defaultValues: {
      name: entity?.name ?? "",
      namePlural: kind === "quantity_units" ? (entity as QuantityUnit | null)?.name_plural ?? "" : "",
      isFreezer: kind === "locations" ? (entity as Location | null)?.is_freezer === true : false,
    },
  });

  const onSubmit = (values: SimpleForm): void => {
    const payload: SimpleEntityValues = {
      id: entity?.id ?? null,
      name: values.name.trim(),
      namePlural: values.namePlural.trim(),
      isFreezer: values.isFreezer,
    };
    save.mutate(payload, { onSuccess: onClose });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {entity === null ? t("create") : t("edit")} · {t(kind === "shopping_locations" ? "tabStores" : kind === "product_groups" ? "tabGroups" : kind === "quantity_units" ? "tabUnits" : "tabLocations")}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{kind === "quantity_units" ? t("unitName") : t("name")}</FormLabel>
                  <FormControl>
                    <Input {...field} autoFocus />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {kind === "quantity_units" && (
              <FormField
                control={form.control}
                name="namePlural"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("unitNamePlural")}</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder={t("unitPluralPlaceholder")} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {kind === "locations" && (
              <FormField
                control={form.control}
                name="isFreezer"
                render={({ field }) => (
                  <FormItem className="flex flex-row items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    </FormControl>
                    <FormLabel className="!mt-0 font-normal">{t("fieldIsFreezer")}</FormLabel>
                  </FormItem>
                )}
              />
            )}
            {save.isError && (
              <p className="text-sm text-destructive" role="alert">
                {save.error instanceof Error ? save.error.message : tCommon("error")}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const productFormSchema = z
  .object({
    name: z.string().min(1),
    barcode: z.string().regex(/^[\d-]*$/, "invalidBarcode"),
    productGroupId: z.string(),
    locationId: z.string(),
    quIdStock: z.string().min(1),
    quIdPurchase: z.string().min(1),
    quFactor: z.number().positive(),
    minStockAmount: z.number().min(0),
    defaultBestBeforeDays: z.number().min(0),
    calories: z.string(),
  })
  .superRefine((values, ctx) => {
    if (values.quIdStock !== values.quIdPurchase && values.quFactor <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["quFactor"], message: "invalidAmount" });
    }
  });
type ProductForm = z.infer<typeof productFormSchema>;

export function ProductFormDialog({
  product,
  groups,
  locations,
  units,
  conversions,
  onClose,
  defaultName = "",
  onSaved,
}: {
  product: Product | null;
  groups: ProductGroup[];
  locations: Location[];
  units: QuantityUnit[];
  conversions: { id: number; product_id: number | null; from_qu_id: number; to_qu_id: number; factor: number }[];
  onClose: () => void;
  /** Prefilled name for “create product” flows started elsewhere (shopping). */
  defaultName?: string;
  /** Called with the created/updated product id — lets the caller chain an
   *  action (e.g. add the new product to the shopping list right away). */
  onSaved?: (productId: number) => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const save = useSaveProduct(conversions);
  const { data: userfields } = useEntityUserfields("products");
  const [userfieldValues, setUserfieldValue] = useEntityUserfieldValues("products", product?.userfields);
  const [picture, setPicture] = useState<PictureChange>({ mode: "keep" });

  const form = useForm<ProductForm>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: product?.name ?? defaultName,
      barcode: "",
      productGroupId: product?.product_group_id !== null && product?.product_group_id !== undefined ? String(product.product_group_id) : "none",
      locationId: product?.location_id !== null && product?.location_id !== undefined ? String(product.location_id) : "none",
      quIdStock: product !== null ? String(product.qu_id_stock) : "",
      quIdPurchase: product !== null ? String(product.qu_id_purchase) : "",
      quFactor:
        product !== null
          ? (conversions.find(
              (conv) => conv.product_id === product.id && conv.from_qu_id === product.qu_id_purchase && conv.to_qu_id === product.qu_id_stock,
            )?.factor ?? 1)
          : 1,
      minStockAmount: product?.min_stock_amount ?? 0,
      defaultBestBeforeDays: product?.default_best_before_days ?? 0,
      calories: product?.calories !== null && product?.calories !== undefined ? String(product.calories) : "",
    },
  });

  const quStock = form.watch("quIdStock");
  const quPurchase = form.watch("quIdPurchase");
  const conversionNeeded = quStock !== quPurchase;
  const productName = form.watch("name");

  const quFactorLabel = useMemo(() => t("fieldQuFactor"), [t]);

  const onSubmit = (values: ProductForm): void => {
    const payload: ProductFormValues = {
      id: product?.id ?? null,
      name: values.name.trim(),
      barcode: values.barcode.trim(),
      productGroupId: values.productGroupId,
      locationId: values.locationId,
      quIdStock: values.quIdStock,
      quIdPurchase: values.quIdPurchase,
      quFactor: values.quFactor,
      minStockAmount: values.minStockAmount,
      defaultBestBeforeDays: values.defaultBestBeforeDays,
      calories: values.calories.trim(),
      userfieldValues: (userfields ?? []).length > 0 ? userfieldValues : null,
      picture,
    };
    save.mutate(payload, {
      onSuccess: (productId) => {
        if (onSaved !== undefined) onSaved(productId);
        onClose();
      },
    });
  };

  const unitName = (id: string): string => units.find((unit) => String(unit.id) === id)?.name ?? "";

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {product === null ? t("create") : t("edit")} · {t("tabProducts")}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("name")}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t("namePlaceholder")} autoFocus />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {product === null && (
              <FormField
                control={form.control}
                name="barcode"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldBarcode")}</FormLabel>
                    <FormControl>
                      <Input {...field} inputMode="numeric" placeholder={t("fieldBarcodePlaceholder")} />
                    </FormControl>
                    <FormMessage>{form.formState.errors.barcode?.message === "invalidBarcode" ? t("invalidBarcode") : undefined}</FormMessage>
                  </FormItem>
                )}
              />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="productGroupId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldGroup")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">{t("none")}</SelectItem>
                        {groups.map((group) => (
                          <SelectItem key={group.id} value={String(group.id)}>
                            {group.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="locationId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldLocation")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">{t("none")}</SelectItem>
                        {locations.map((location) => (
                          <SelectItem key={location.id} value={String(location.id)}>
                            {location.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField
                control={form.control}
                name="quIdPurchase"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldQuPurchase")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {units.map((unit) => (
                          <SelectItem key={unit.id} value={String(unit.id)}>
                            {unit.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="quIdStock"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldQuStock")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {units.map((unit) => (
                          <SelectItem key={unit.id} value={String(unit.id)}>
                            {unit.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            {conversionNeeded && (
              <FormField
                control={form.control}
                name="quFactor"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      {quFactorLabel} · 1 {unitName(quPurchase)} = ? {unitName(quStock)}
                    </FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        min="0"
                        {...field}
                        onChange={(event) => field.onChange(Number(event.target.value))}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <FormField
                control={form.control}
                name="minStockAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldMinStock")}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="any"
                        inputMode="decimal"
                        min="0"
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
                name="defaultBestBeforeDays"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldShelfLife")}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="1"
                        inputMode="numeric"
                        min="0"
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
                name="calories"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("fieldCalories")}</FormLabel>
                    <FormControl>
                      <Input type="number" step="any" inputMode="decimal" min="0" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            {(userfields ?? []).length > 0 && (
              <UserfieldSection
                fields={userfields ?? []}
                values={userfieldValues}
                onChange={setUserfieldValue}
                disabled={save.isPending}
                label={t("productUserfields")}
              />
            )}
            <PictureField
              group="productpictures"
              currentFileName={product?.picture_file_name ?? null}
              change={picture}
              onPick={setPicture}
              disabled={save.isPending}
              alt={productName}
            />
            {save.isError && (
              <p className="text-sm text-destructive" role="alert">
                {save.error instanceof Error ? save.error.message : tCommon("error")}
              </p>
            )}
            <DialogFooter>
              <Label className="sr-only">{tDialogs("productRequired")}</Label>
              <Button type="button" variant="outline" onClick={onClose} disabled={save.isPending}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {tCommon("save")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
