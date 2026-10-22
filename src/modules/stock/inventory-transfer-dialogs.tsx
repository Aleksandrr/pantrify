"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  useCurrency,
  useInventoryStock,
  useLocations,
  useTransferStock,
} from "./use-stock";
import { type DialogProps, isoOrNull, optionalNumber } from "./stock-dialog-shared";
import { formatSignedAmount } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Inventory (set exact amount). */
const inventoryFormSchema = z.object({
  newAmount: z.number().min(0),
  dueDate: z.string().optional(),
  price: z.string().optional(),
});
type InventoryForm = z.infer<typeof inventoryFormSchema>;

export function InventoryDialog({ product, onClose }: DialogProps) {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const currency = useCurrency();
  const mutation = useInventoryStock();

  const form = useForm<InventoryForm>({
    resolver: zodResolver(inventoryFormSchema),
    defaultValues: { newAmount: product.stock_amount, dueDate: "", price: "" },
  });
  const newAmount = form.watch("newAmount");
  const diff = newAmount - product.stock_amount;

  const onSubmit = (values: InventoryForm) => {
    mutation.mutate(
      {
        productId: product.product.id,
        productName: product.product.name,
        input: {
          new_amount: values.newAmount,
          best_before_date: isoOrNull(values.dueDate),
          price: optionalNumber(values.price),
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
            {t("inventoryTitle")} — {product.product.name}
          </DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="newAmount"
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
            {diff !== 0 && (
              <p className="text-sm font-medium tabular-nums">
                {t("inventoryDiff", { diff: formatSignedAmount(diff) })}
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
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
            </div>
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
                {t("inventorySubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/** Transfer between locations. */
const transferFormSchema = z.object({
  amount: z.number().positive(),
  fromLocationId: z.string().optional(),
  toLocationId: z.string(),
});
type TransferForm = z.infer<typeof transferFormSchema>;

export function TransferDialog({ product, onClose }: DialogProps) {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const mutation = useTransferStock();
  const { data: locations } = useLocations();

  const form = useForm<TransferForm>({
    resolver: zodResolver(transferFormSchema),
    defaultValues: {
      amount: 1,
      fromLocationId: product.product.location_id !== null ? String(product.product.location_id) : "none",
      toLocationId: "",
    },
  });

  const onSubmit = (values: TransferForm) => {
    mutation.mutate(
      {
        productId: product.product.id,
        productName: product.product.name,
        input: {
          amount: values.amount,
          from_location_id: values.fromLocationId !== "" && values.fromLocationId !== "none" ? Number(values.fromLocationId) : undefined,
          to_location_id: Number(values.toLocationId),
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
            {t("transferTitle")} — {product.product.name}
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
            <div className="grid grid-cols-2 gap-3">
              <FormField
                control={form.control}
                name="fromLocationId"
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
                name="toLocationId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("transferTo")}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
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
                {t("transferSubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
