"use client";

/**
 * Диалоги простых сущностей справочников: подтверждение удаления и
 * создание/редактирование (места, магазины, группы, единицы)
 * (разрез master-data-dialogs.tsx, итерация #27).
 */

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AlertTriangle } from "lucide-react";
import type { Location, ProductGroup, QuantityUnit, Store } from "@/lib/grocy/schemas/product";
import { type SimpleEntityKind, type SimpleEntityValues, useSaveSimpleEntity } from "./use-master-data";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";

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

