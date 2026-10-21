"use client";

import { PackagePlus, Plus, ShoppingBasket, StickyNote } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useAddShoppingItem, useRemoveShoppingItem } from "./use-shopping";
import {
  useCreateShoppingList,
  useDeleteShoppingList,
  useRenameShoppingList,
} from "./use-shopping";
import { useAddStock, useCurrency, useLocations, useProductGroups, useQuantityUnits, useStores } from "@/modules/stock/use-stock";
import { useProductConversions } from "@/modules/master-data/use-master-data";
import type { ShoppingItemView } from "./shopping-logic";
import type { ShoppingRowIdentity } from "./use-shopping";
import type { Product } from "@/lib/grocy/schemas/product";
import type { ShoppingList } from "@/lib/grocy/schemas/shopping";
import { ProductFormDialog } from "@/modules/master-data/master-data-dialogs";
import { formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/**
 * Inline quick-add (iteration #12): THE one way to add things to the list —
 * type a name, pick a suggestion (Enter adds with amount 1), or use the two
 * action rows at the bottom of the dropdown: add a free-form note row or
 * create a new product right here and add it. The separate multi-add dialog
 * is gone (the user asked to keep a single flow).
 */
export function InlineAddProduct({ listId, products }: { listId: number; products: Product[] }) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const add = useAddShoppingItem();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [createName, setCreateName] = useState<string | null>(null);

  // Product-form data (lazily rendered once the user asks to create one).
  const { data: groups } = useProductGroups();
  const { data: locations } = useLocations();
  const { data: units } = useQuantityUnits();
  const { data: conversions } = useProductConversions();

  const trimmed = query.trim();
  const filtered = useMemo(() => {
    const needle = trimmed.toLowerCase();
    if (needle.length === 0) return [];
    return products.filter((product) => product.name.toLowerCase().includes(needle)).slice(0, 8);
  }, [products, trimmed]);

  const submit = (product: Product): void => {
    add.mutate(
      {
        listId,
        productId: product.id,
        amount: 1,
        quId: product.qu_id_purchase,
        note: null,
        productName: product.name,
      },
      { onSuccess: () => setQuery("") },
    );
  };

  const submitNote = (): void => {
    if (trimmed.length === 0) return;
    add.mutate(
      {
        listId,
        productId: null,
        amount: 1,
        quId: null,
        note: trimmed,
        productName: trimmed,
      },
      { onSuccess: () => setQuery("") },
    );
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Escape") {
      setQuery("");
      setOpen(false);
      return;
    }
    if (event.key !== "Enter") return;
    const first = filtered[0];
    if (first !== undefined) submit(first);
  };

  const showList = open && trimmed.length > 0;
  const createOpen = createName !== null;

  return (
    <div className="relative">
      <div className="relative">
        <Plus
          className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            // Let click land on a suggestion before the listbox unmounts.
            window.setTimeout(() => setOpen(false), 150);
          }}
          onKeyDown={onKeyDown}
          placeholder={t("addInlinePlaceholder")}
          aria-label={t("addInlinePlaceholder")}
          className="pl-10"
          type="search"
          autoComplete="off"
        />
      </div>
      {showList && (
        <ul
          role="listbox"
          aria-label={t("product")}
          className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-lg border bg-popover shadow-lg"
        >
          {filtered.map((product) => (
            <li key={product.id}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => submit(product)}
                className="w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                {product.name}
              </button>
            </li>
          ))}
          <li className="border-t" aria-hidden />
          <li>
            <button
              type="button"
              onClick={submitNote}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <StickyNote className="size-4 shrink-0" aria-hidden />
              {t("addNoteInline", { name: trimmed })}
            </button>
          </li>
          <li>
            <button
              type="button"
              onClick={() => setCreateName(trimmed)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-primary transition-colors hover:bg-primary/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <PackagePlus className="size-4 shrink-0" aria-hidden />
              {t("createProductInline", { name: trimmed })}
            </button>
          </li>
        </ul>
      )}
      {add.isError && (
        <p className="mt-1 text-sm text-destructive" role="alert">
          {translateGrocyError(add.error, tCommon)}
        </p>
      )}

      {createOpen && (
        <ProductFormDialog
          product={null}
          defaultName={createName ?? ""}
          groups={groups ?? []}
          locations={locations ?? []}
          units={units ?? []}
          conversions={conversions ?? []}
          onSaved={(productId) => {
            // Chain: the fresh product goes straight onto the list. qu_id is
            // omitted — Grocy defaults to the product's purchase unit.
            add.mutate({
              listId,
              productId,
              amount: 1,
              quId: null,
              note: null,
              productName: createName ?? "",
            });
          }}
          onClose={() => setCreateName(null)}
        />
      )}
    </div>
  );
}

/** Create or rename a purchase (shopping list). */
export function PurchaseNameDialog({
  list,
  onClose,
}: {
  list: ShoppingList | null;
  onClose: () => void;
}) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const create = useCreateShoppingList();
  const rename = useRenameShoppingList();
  const [name, setName] = useState(list?.name ?? "");
  const busy = create.isPending || rename.isPending;

  const submit = (): void => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    if (list === null) {
      create.mutate({ name: trimmed }, { onSuccess: onClose });
    } else {
      rename.mutate({ listId: list.id, name: trimmed }, { onSuccess: onClose });
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{list === null ? t("newPurchaseTitle") : t("renamePurchase")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="purchase-name">{t("purchaseName")}</Label>
            <Input
              id="purchase-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("purchaseNamePlaceholder")}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Enter") submit();
              }}
            />
          </div>
          {(create.isError || rename.isError) && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(create.error ?? rename.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" onClick={submit} disabled={busy || name.trim().length === 0}>
            {tCommon("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Delete a purchase (shopping list) with confirmation. */
export function DeletePurchaseDialog({ list, onClose }: { list: ShoppingList; onClose: () => void }) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const remove = useDeleteShoppingList();
  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("deletePurchase")}</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">{t("deletePurchaseWarning")}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={remove.isPending}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() => remove.mutate({ listId: list.id }, { onSuccess: onClose })}
          >
            {tCommon("remove")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface CheckoutDialogProps {
  listId: number;
  items: ShoppingItemView[];
  products: Product[];
  onClose: () => void;
}

/** Batch purchase: every ticked item goes to stock in one submit,
 *  then leaves the list (design.md §8.3). */
export function CheckoutDialog({ listId, items, products, onClose }: CheckoutDialogProps) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const currency = useCurrency();
  const purchase = useAddStock();
  const removeItem = useRemoveShoppingItem();
  const { data: stores } = useStores();
  const [storeId, setStoreId] = useState("none");
  const [amounts, setAmounts] = useState<Record<number, number>>(() => {
    const initial: Record<number, number> = {};
    for (const item of items) {
      if (item.productId !== null) initial[item.productId] = Math.max(1, item.amount);
    }
    return initial;
  });
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const dueDateFor = (product: Product | undefined): string | undefined => {
    const days = product?.default_best_before_days ?? 0;
    if (days <= 0) return undefined;
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  };

  const total = items.reduce((sum, item) => {
    if (item.productId === null) return sum;
    const price = Number(prices[item.productId] ?? "");
    const amount = amounts[item.productId] ?? item.amount;
    if (!Number.isFinite(price) || price <= 0) return sum;
    return sum + price * amount;
  }, 0);

  const submit = async (): Promise<void> => {
    setBusy(true);
    setFailure(null);
    try {
      for (const item of items) {
        if (item.productId === null) continue;
        const product = productById.get(item.productId);
        const amount = amounts[item.productId] ?? item.amount;
        const priceRaw = prices[item.productId];
        const price = priceRaw && priceRaw.length > 0 ? Number(priceRaw) : undefined;
        await purchase.mutateAsync({
          productId: item.productId,
          productName: item.name,
          input: {
            amount,
            ...(Number.isFinite(price) && price !== undefined && price > 0 ? { price } : {}),
            ...(dueDateFor(product) !== undefined ? { best_before_date: dueDateFor(product) } : {}),
            ...(storeId !== "none" && storeId !== "" ? { store_id: Number(storeId) } : {}),
          },
        });
        const row: ShoppingRowIdentity = {
          itemId: item.itemId,
          listId,
          productId: item.productId,
          note: item.note,
          productName: item.name,
        };
        await removeItem.mutateAsync({ row });
      }
      onClose();
    } catch (error) {
      setFailure(translateGrocyError(error, tCommon));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingBasket className="size-5 text-primary" aria-hidden />
            {t("checkoutTitle")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          {/* Видимые подписи колонок (обратная связь итерации #23): было
              два безымянных поля с одним aria-label — что вводить, неясно. */}
          <div className="flex items-center gap-2 px-3 pb-1 text-xs font-medium text-muted-foreground" aria-hidden>
            <span className="min-w-0 flex-1">{t("checkoutColProduct")}</span>
            <span className="w-20 shrink-0 text-center">{t("checkoutColAmount")}</span>
            <span className="w-24 shrink-0 text-center">{t("checkoutColPrice")}</span>
          </div>
          <ul className="divide-y rounded-lg border" aria-label={t("itemsDone")}>
            {items.map((item) => {
              const productId = item.productId;
              if (productId === null) return null;
              const amount = amounts[productId] ?? item.amount;
              const price = prices[productId] ?? "";
              return (
                <li key={item.itemId} className="flex items-center gap-2 px-3 py-2.5">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium">{item.name}</p>
                  <Input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    min="0"
                    value={amount}
                    onChange={(event) =>
                      setAmounts((prev) => ({
                        ...prev,
                        [productId]: Math.max(0, Number(event.target.value)),
                      }))
                    }
                    aria-label={tCommon("amount")}
                    className="w-20 text-center tabular-nums"
                  />
                  <Input
                    type="number"
                    step="any"
                    inputMode="decimal"
                    min="0"
                    placeholder="—"
                    value={price}
                    onChange={(event) =>
                      setPrices((prev) => ({ ...prev, [productId]: event.target.value }))
                    }
                    aria-label={tDialogs("price", { currency })}
                    className="w-24 text-center tabular-nums"
                  />
                </li>
              );
            })}
          </ul>
          <div className="space-y-2">
            <Label htmlFor="checkout-store">{tDialogs("store")}</Label>
            <Select value={storeId} onValueChange={setStoreId}>
              <SelectTrigger id="checkout-store">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{tCommon("all")}</SelectItem>
                {(stores ?? []).map((store) => (
                  <SelectItem key={store.id} value={String(store.id)}>
                    {store.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {total > 0 && (
            <p className="text-right text-sm text-muted-foreground">
              {t("checkoutTotal")}: <span className="font-semibold text-foreground">{formatPrice(total, currency)}</span>
            </p>
          )}
          {failure !== null && (
            <p className="text-sm text-destructive" role="alert">
              {failure}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" disabled={busy} onClick={() => void submit()}>
            {t("checkoutSubmit")}
          </Button>
        </DialogFooter>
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

/** Buy a single list item: add it to stock, optionally dropping the list row. */
export function ShoppingPurchaseDialog({ item, listId, product, onClose }: PurchaseDialogProps) {
  const t = useTranslations("shopping");
  const tCommon = useTranslations("common");
  const tDialogs = useTranslations("dialogs");
  const currency = useCurrency();
  const purchase = useAddStock();
  const removeItem = useRemoveShoppingItem();
  const { data: stores } = useStores();
  const { data: locations } = useLocations();
  const [amount, setAmount] = useState(Math.max(1, item.amount));
  const [price, setPrice] = useState("");
  const [dueDate, setDueDate] = useState(() => {
    const days = product?.default_best_before_days ?? 0;
    if (days <= 0) return "";
    return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  });
  const [storeId, setStoreId] = useState("none");
  const [locationId, setLocationId] = useState(
    product?.location_id !== null && product?.location_id !== undefined ? String(product.location_id) : "none",
  );
  const [removeFromList, setRemoveFromList] = useState(true);

  const row: ShoppingRowIdentity = {
    itemId: item.itemId,
    listId,
    productId: item.productId,
    note: item.note,
    productName: item.name,
  };

  const submit = (): void => {
    if (item.productId === null) return;
    const priceNumber = price.length > 0 ? Number(price) : undefined;
    purchase.mutate(
      {
        productId: item.productId,
        productName: item.name,
        input: {
          amount,
          ...(Number.isFinite(priceNumber) && priceNumber !== undefined ? { price: priceNumber } : {}),
          ...(dueDate.length > 0 ? { best_before_date: dueDate } : {}),
          ...(storeId !== "none" && storeId !== "" ? { store_id: Number(storeId) } : {}),
          ...(locationId !== "none" && locationId !== "" ? { location_id: Number(locationId) } : {}),
        },
      },
      {
        onSuccess: () => {
          if (removeFromList) removeItem.mutate({ row });
          onClose();
        },
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {t("purchaseTitle")} — {item.name}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sp-amount">{tCommon("amount")}</Label>
              <Input
                id="sp-amount"
                type="number"
                step="any"
                inputMode="decimal"
                min="0"
                value={amount}
                onChange={(event) => setAmount(Math.max(0, Number(event.target.value)))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-price">{tDialogs("price", { currency })}</Label>
              <Input
                id="sp-price"
                type="number"
                step="any"
                inputMode="decimal"
                min="0"
                placeholder="—"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sp-due">{tDialogs("dueDate")}</Label>
            <Input
              id="sp-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sp-store">{tDialogs("store")}</Label>
              <Select value={storeId} onValueChange={setStoreId}>
                <SelectTrigger id="sp-store">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tCommon("all")}</SelectItem>
                  {(stores ?? []).map((store) => (
                    <SelectItem key={store.id} value={String(store.id)}>
                      {store.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-location">{tDialogs("location")}</Label>
              <Select value={locationId} onValueChange={setLocationId}>
                <SelectTrigger id="sp-location">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tCommon("all")}</SelectItem>
                  {(locations ?? []).map((location) => (
                    <SelectItem key={location.id} value={String(location.id)}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {price.length > 0 && amount > 0 && (
            <p className="text-sm text-muted-foreground">
              {tDialogs("total", { total: formatPrice(Number(price) * amount, currency) })}
            </p>
          )}
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={removeFromList} onCheckedChange={(checked) => setRemoveFromList(checked === true)} />
            {t("removeFromList")}
          </label>
          {(purchase.isError || removeItem.isError) && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(purchase.error ?? removeItem.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={purchase.isPending}>
            {tCommon("cancel")}
          </Button>
          <Button type="button" disabled={purchase.isPending || item.productId === null} onClick={submit}>
            {t("purchaseSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
