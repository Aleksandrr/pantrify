"use client";

/**
 * Диалоги «покупок» (списков покупок) и одиночной покупки позиции
 * (разрез shopping-dialogs.tsx, итерация #27).
 */

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  useCreateShoppingList,
  useDeleteShoppingList,
  useRemoveShoppingItem,
  useRenameShoppingList,
} from "./use-shopping";
import { useAddStock, useCurrency, useLocations, useStores } from "@/modules/stock/use-stock";
import type { ShoppingItemView } from "./shopping-logic";
import type { ShoppingRowIdentity } from "./use-shopping";
import type { Product } from "@/lib/grocy/schemas/product";
import type { ShoppingList } from "@/lib/grocy/schemas/shopping";
import { formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
