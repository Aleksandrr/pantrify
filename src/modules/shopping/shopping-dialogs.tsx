"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAddShoppingItem, useRemoveShoppingItem } from "./use-shopping";
import { useAddStock, useCurrency, useLocations, useStores } from "@/modules/stock/use-stock";
import { ProductPicker } from "./product-picker";
import type { ShoppingItemView } from "./shopping-logic";
import type { ShoppingRowIdentity } from "./use-shopping";
import type { Product } from "@/lib/grocy/schemas/product";
import { formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface AddItemDialogProps {
  listId: number;
  products: Product[];
  onClose: () => void;
}

const addNoteFormSchema = z.object({
  text: z.string().min(1).max(500),
});
type AddNoteForm = z.infer<typeof addNoteFormSchema>;

/** Add a product or a free-text note to the shopping list. */
export function AddItemDialog({ listId, products, onClose }: AddItemDialogProps) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const mutation = useAddShoppingItem();

  const addItemFormSchema = useMemo(
    () =>
      z.object({
        productId: z.number().int().positive(tDialogs("productRequired")),
        amount: z.number().positive(tDialogs("invalidAmount")),
        note: z.string().max(500),
      }),
    [tDialogs],
  );
  type AddItemForm = z.infer<typeof addItemFormSchema>;

  const productForm = useForm<AddItemForm>({
    resolver: zodResolver(addItemFormSchema),
    defaultValues: { productId: 0, amount: 1, note: "" },
  });
  const noteForm = useForm<AddNoteForm>({
    resolver: zodResolver(addNoteFormSchema),
    defaultValues: { text: "" },
  });

  const selectedProduct = products.find((p) => p.id === productForm.watch("productId")) ?? null;

  const submitProduct = (values: AddItemForm): void => {
    mutation.mutate(
      {
        listId,
        productId: values.productId,
        amount: values.amount,
        quId: selectedProduct?.qu_id_purchase ?? null,
        note: values.note.length > 0 ? values.note : null,
        productName: selectedProduct?.name ?? null,
      },
      { onSuccess: onClose },
    );
  };

  const submitNote = (values: AddNoteForm): void => {
    mutation.mutate(
      {
        listId,
        productId: null,
        amount: 1,
        quId: null,
        note: values.text,
        productName: values.text,
      },
      { onSuccess: onClose },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addItem")}</DialogTitle>
        </DialogHeader>
        <Tabs defaultValue="product">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="product">{t("product")}</TabsTrigger>
            <TabsTrigger value="note">{t("addNote")}</TabsTrigger>
          </TabsList>
          <TabsContent value="product">
            <Form {...productForm}>
              <form onSubmit={productForm.handleSubmit(submitProduct)} className="space-y-4" noValidate>
                <FormField
                  control={productForm.control}
                  name="productId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("product")}</FormLabel>
                      <FormControl>
                        <ProductPicker
                          products={products}
                          value={products.find((p) => p.id === field.value) ?? null}
                          onSelect={(product) => field.onChange(product?.id ?? null)}
                          placeholder={tCommon("search")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={productForm.control}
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
                          onChange={(event) => field.onChange(Number(event.target.value))}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={productForm.control}
                  name="note"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("noteLabel")}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t("notePlaceholder")} />
                      </FormControl>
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
                    {t("addSubmit")}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </TabsContent>
          <TabsContent value="note">
            <Form {...noteForm}>
              <form onSubmit={noteForm.handleSubmit(submitNote)} className="space-y-4" noValidate>
                <FormField
                  control={noteForm.control}
                  name="text"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("noteLabel")}</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder={t("notePlaceholder")} />
                      </FormControl>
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
                    {t("addSubmit")}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

interface PurchaseDialogProps {
  item: ShoppingItemView;
  listId: number;
  product: Product | null;
  onClose: () => void;
}

/** Buy a list item: add it to stock, optionally dropping the list row. */
export function ShoppingPurchaseDialog({ item, listId, product, onClose }: PurchaseDialogProps) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const currency = useCurrency();
  const purchase = useAddStock();
  const removeItem = useRemoveShoppingItem();
  const { data: stores } = useStores();
  const { data: locations } = useLocations();

  const defaultDue = useMemo(() => {
    const days = product?.default_best_before_days ?? 0;
    if (days <= 0) return "";
    const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
  }, [product?.default_best_before_days]);

  const purchaseFormSchema = useMemo(
    () =>
      z.object({
        amount: z.number().positive(tDialogs("invalidAmount")),
        price: z.string().optional(),
        dueDate: z.string().optional(),
        storeId: z.string().optional(),
        locationId: z.string().optional(),
        removeFromList: z.boolean(),
      }),
    [tDialogs],
  );
  type PurchaseForm = z.infer<typeof purchaseFormSchema>;

  const form = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      amount: Math.max(1, item.amount),
      price: "",
      dueDate: defaultDue,
      storeId: "none",
      locationId: product?.location_id !== null && product?.location_id !== undefined ? String(product.location_id) : "none",
      removeFromList: true,
    },
  });

  const row: ShoppingRowIdentity = {
    itemId: item.itemId,
    listId,
    productId: item.productId,
    note: item.note,
    productName: item.name,
  };

  const onSubmit = (values: PurchaseForm): void => {
    if (item.productId === null) return;
    const price = values.price && values.price.length > 0 ? Number(values.price) : undefined;
    purchase.mutate(
      {
        productId: item.productId,
        productName: item.name,
        input: {
          amount: values.amount,
          price: Number.isFinite(price) ? price : undefined,
          best_before_date: values.dueDate && values.dueDate.length > 0 ? values.dueDate : undefined,
          store_id: values.storeId !== "" && values.storeId !== "none" ? Number(values.storeId) : undefined,
          location_id: values.locationId !== "" && values.locationId !== "none" ? Number(values.locationId) : undefined,
        },
      },
      {
        onSuccess: () => {
          if (values.removeFromList) removeItem.mutate({ row });
          onClose();
        },
      },
    );
  };

  const amount = form.watch("amount");
  const priceNumber = form.watch("price");

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("purchaseTitle")} — {item.name}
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
                      onChange={(event) => field.onChange(Number(event.target.value))}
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
                  <FormLabel>{tDialogs("price", { currency })}</FormLabel>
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
                  <FormLabel>{tDialogs("dueDate")}</FormLabel>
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
                    <FormLabel>{tDialogs("store")}</FormLabel>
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
                    <FormLabel>{tDialogs("location")}</FormLabel>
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
            {priceNumber !== undefined && priceNumber.length > 0 && amount > 0 && (
              <p className="text-sm text-muted-foreground">
                {tDialogs("total", { total: formatPrice(Number(priceNumber) * amount, currency) })}
              </p>
            )}
            <FormField
              control={form.control}
              name="removeFromList"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center gap-2">
                  <FormControl>
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => field.onChange(checked === true)}
                    />
                  </FormControl>
                  <FormLabel className="!mt-0 font-normal">{t("removeFromList")}</FormLabel>
                </FormItem>
              )}
            />
            {(purchase.isError || removeItem.isError) && (
              <p className="text-sm text-destructive" role="alert">
                {translateGrocyError(purchase.error ?? removeItem.error, tCommon)}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {tCommon("cancel")}
              </Button>
              <Button type="submit" disabled={purchase.isPending || item.productId === null}>
                {t("purchaseSubmit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
