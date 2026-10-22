"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAddStock, useCurrency, useLocations, useStores } from "./use-stock";
import { type DialogProps, addDays, isoOrNull, optionalNumber } from "./stock-dialog-shared";
import { formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Purchase (add stock). */
const purchaseFormSchema = z.object({
  amount: z.number().positive(),
  price: z.string().optional(),
  dueDate: z.string().optional(),
  storeId: z.string().optional(),
  locationId: z.string().optional(),
  note: z.string().max(500).optional(),
});
type PurchaseForm = z.infer<typeof purchaseFormSchema>;

export function PurchaseDialog({ product, onClose }: DialogProps) {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const mutation = useAddStock();
  const { data: stores } = useStores();
  const { data: locations } = useLocations();
  const defaultDue = useMemo(
    () =>
      product.product.default_best_before_days > 0
        ? addDays(new Date(), product.product.default_best_before_days)
        : undefined,
    [product.product.default_best_before_days],
  );

  const form = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      amount: 1,
      price: product.last_price !== null ? String(product.last_price) : "",
      dueDate: defaultDue ?? "",
      storeId: "none",
      locationId: product.product.location_id !== null ? String(product.product.location_id) : "none",
      note: "",
    },
  });
  const amount = form.watch("amount");
  const price = optionalNumber(form.watch("price"));

  const onSubmit = (values: PurchaseForm) => {
    mutation.mutate(
      {
        productId: product.product.id,
        productName: product.product.name,
        input: {
          amount: values.amount,
          price: optionalNumber(values.price),
          best_before_date: isoOrNull(values.dueDate),
          store_id: values.storeId !== "" && values.storeId !== "none" ? Number(values.storeId) : undefined,
          location_id: values.locationId !== "" && values.locationId !== "none" ? Number(values.locationId) : undefined,
          note: values.note && values.note.length > 0 ? values.note : undefined,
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
            {t("purchaseTitle")} — {product.product.name}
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
              name="price"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("price", { currency })}</FormLabel>
                  <FormControl>
                    <Input type="number" step="any" inputMode="decimal" min="0" placeholder="—" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="dueDate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("dueDate")}</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="storeId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("store")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="none">{tCommon("all")}</SelectItem>
                        {(stores ?? []).map((store) => (
                          <SelectItem key={store.id} value={String(store.id)}>
                            {store.name}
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
            </div>
            {price !== undefined && amount > 0 && (
              <p className="text-sm text-muted-foreground">
                {t("total", { total: formatPrice(price * amount, currency) })}
              </p>
            )}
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
                {t("purchaseSubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
