"use client";

import { ArrowRight, PackagePlus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Product } from "@/lib/grocy/schemas/product";
import { ProductPicker } from "@/modules/shopping/product-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

/** Inline quick-restock request (iteration #48): product + amount only. */
export interface QuickAddRequest {
  product: Product;
  amount: number;
}

/**
 * «Пополнить склад» picker (iteration #38): the stock toolbar's add button
 * opens this dialog — picking a product stages it with an INLINE amount
 * field (iteration #48: «добавление нового значения инлайн»), so the common
 * case is one tap + one number — «Добавить» purchases straight away without
 * the full form; «Подробнее…» chains into the purchase dialog (price, due
 * date, store — the existing purchaseTargetId flow). A typed name that
 * matches nothing offers the inline «Создать продукт «имя»» path
 * (ProductFormDialog → purchase). All routes land the product in the table
 * without hunting through the search field's hidden create entry.
 */
export function AddToStockDialog({
  products,
  unitLabel,
  onQuickAdd,
  quickAddPending,
  onPick,
  onCreateProduct,
  onClose,
}: {
  products: Product[];
  /** Stock-unit name for the staged product (the amount is in stock units). */
  unitLabel: (product: Product) => string;
  /** Inline path: add the staged product with the typed amount straight away. */
  onQuickAdd: (request: QuickAddRequest) => void;
  quickAddPending: boolean;
  /** Detailed path: open the full purchase dialog for the product. */
  onPick: (productId: number) => void;
  onCreateProduct: (name: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("stock");
  const tCommon = useTranslations("common");
  const [query, setQuery] = useState("");
  const [staged, setStaged] = useState<Product | null>(null);
  const [amountText, setAmountText] = useState("1");

  const amount = Number(amountText);
  const amountValid = Number.isFinite(amount) && amount > 0;

  const unstage = () => {
    setStaged(null);
    setAmountText("1");
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addToStockTitle")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <ProductPicker
            products={products}
            value={staged}
            onSelect={(product) => {
              if (product !== null) {
                setStaged(product);
                setAmountText("1");
              } else {
                unstage();
              }
            }}
            onQueryChange={setQuery}
            placeholder={t("addToStockPlaceholder")}
          />
          {staged !== null && (
            <div className="space-y-3 rounded-xl border bg-card p-3">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <p className="min-w-0 truncate text-sm font-medium" title={staged.name}>
                  {staged.name}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label={tCommon("clear")}
                  onClick={unstage}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              </div>
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1 space-y-1">
                  <span className="block text-xs font-medium text-muted-foreground">{tCommon("amount")}</span>
                  <div className="relative">
                    <Input
                      type="number"
                      step="any"
                      inputMode="decimal"
                      min="0"
                      value={amountText}
                      onChange={(event) => setAmountText(event.target.value)}
                      aria-label={tCommon("amount")}
                      className="pr-14"
                      autoFocus
                      onFocus={(event) => event.target.select()}
                    />
                    {unitLabel(staged).length > 0 && (
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        {unitLabel(staged)}
                      </span>
                    )}
                  </div>
                </label>
                <Button
                  type="button"
                  disabled={!amountValid || quickAddPending}
                  onClick={() => onQuickAdd({ product: staged, amount })}
                >
                  <PackagePlus className="size-4" aria-hidden />
                  {t("addToStockQuickAdd")}
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground hover:text-foreground"
                title={t("addToStockDetailedHint")}
                onClick={() => onPick(staged.id)}
              >
                {t("addToStockDetailed")}
                <ArrowRight className="size-4" aria-hidden />
              </Button>
            </div>
          )}
          {staged === null && query.trim().length > 0 && (
            <Button type="button" variant="outline" className="w-full" onClick={() => onCreateProduct(query.trim())}>
              <PackagePlus className="size-4" aria-hidden />
              {t("createProductInline", { name: query.trim() })}
            </Button>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {tCommon("cancel")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
