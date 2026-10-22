"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useConsumeStock, useLocations, useOpenStock } from "./use-stock";
import { type DialogProps } from "./stock-dialog-shared";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Consume. */
const consumeFormSchema = z.object({
  amount: z.number().positive(),
  spoiled: z.boolean(),
  locationId: z.string().optional(),
});
type ConsumeForm = z.infer<typeof consumeFormSchema>;

export function ConsumeDialog({ product, onClose }: DialogProps) {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const mutation = useConsumeStock();
  const { data: locations } = useLocations();
  const maxAmount = product.stock_amount;

  const form = useForm<ConsumeForm>({
    resolver: zodResolver(consumeFormSchema),
    defaultValues: {
      amount: Math.min(1, Math.max(maxAmount, 1)),
      spoiled: false,
      locationId: "none",
    },
  });

  const onSubmit = (values: ConsumeForm) => {
    mutation.mutate(
      {
        productId: product.product.id,
        productName: product.product.name,
        input: {
          amount: values.amount,
          spoiled: values.spoiled,
          location_id: values.locationId !== "" && values.locationId !== "none" ? Number(values.locationId) : undefined,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("consumeTitle")} — {product.product.name}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{tCommon("amount")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      min="0"
                      {...field}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="locationId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("location")}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">{tCommon("all")}</SelectItem>
                      {(locations ?? []).map((location) => (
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
            <FormField
              control={form.control}
              name="spoiled"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                  </FormControl>
                  <FormLabel className="!mt-0 font-normal">{t("consumeSpoiled")}</FormLabel>
                </FormItem>
              )}
            />
            {mutation.isError && (
              <p className="text-sm text-destructive" role="alert">
                {translateGrocyError(mutation.error, tCommon)}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" variant="destructive" disabled={mutation.isPending || maxAmount <= 0}>
                {t("consumeSubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** Open (mark as opened). */
const openFormSchema = z.object({
  amount: z.number().positive(),
  locationId: z.string().optional(),
});
type OpenForm = z.infer<typeof openFormSchema>;

export function OpenDialog({ product, onClose }: DialogProps) {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const mutation = useOpenStock();
  const { data: locations } = useLocations();

  const form = useForm<OpenForm>({
    resolver: zodResolver(openFormSchema),
    defaultValues: {
      amount: product.product.quick_open_amount ?? 1,
      locationId: "none",
    },
  });

  const onSubmit = (values: OpenForm) => {
    mutation.mutate(
      {
        productId: product.product.id,
        productName: product.product.name,
        input: {
          amount: values.amount,
          location_id: values.locationId !== "" && values.locationId !== "none" ? Number(values.locationId) : undefined,
        },
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {t("openTitle")} — {product.product.name}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{tCommon("amount")}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      min="0"
                      {...field}
                      onChange={(e) => field.onChange(Number(e.target.value))}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="locationId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("transferFrom")}</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">{tCommon("all")}</SelectItem>
                      {(locations ?? []).map((location) => (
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
            {mutation.isError && (
              <p className="text-sm text-destructive" role="alert">
                {translateGrocyError(mutation.error, tCommon)}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={mutation.isPending}>
                {t("openSubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

