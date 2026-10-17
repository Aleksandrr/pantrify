"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  useAddStock,
  useConsumeStock,
  useCurrency,
  useInventoryStock,
  useLocations,
  useOpenStock,
  useStores,
  useTransferStock,
} from "./use-stock";
import type { StockProduct } from "@/lib/grocy/schemas/stock";
import { formatPrice, formatSignedAmount } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useMemo } from "react";

interface DialogProps {
  product: StockProduct;
  onClose: () => void;
}

function addDays(date: Date, days: number): string {
  const result = new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  return result.toISOString().slice(0, 10);
}

function isoOrNull(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

function optionalNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.length === 0) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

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
          <DialogDescription>{t("purchaseDesc")}</DialogDescription>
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
          <DialogDescription>{t("consumeDesc")}</DialogDescription>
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
          <DialogDescription>{t("inventoryDesc")}</DialogDescription>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t("inventoryHint")}</p>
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
          <DialogDescription>{t("transferDesc")}</DialogDescription>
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
          <DialogDescription>{t("openDesc")}</DialogDescription>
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

