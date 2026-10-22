"use client";

/**
 * «Оформить покупку»: пакетное проведение отмеченных позиций в склад
 * (разрез shopping-dialogs.tsx, итерация #27).
 */

import { ShoppingBasket } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useRemoveShoppingItem } from "./use-shopping";
import { useAddStock, useCurrency, useStores } from "@/modules/stock/use-stock";
import type { ShoppingItemView } from "./shopping-logic";
import type { ShoppingRowIdentity } from "./use-shopping";
import type { Product } from "@/lib/grocy/schemas/product";
import { formatPrice } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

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
