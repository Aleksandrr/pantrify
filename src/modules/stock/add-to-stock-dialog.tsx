"use client";

import { PackagePlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { Product } from "@/lib/grocy/schemas/product";
import { ProductPicker } from "@/modules/shopping/product-picker";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * «Пополнить склад» picker (iteration #38): the stock toolbar's add button
 * opens this dialog — picking a product chains straight into the purchase
 * dialog (the existing purchaseTargetId flow), and a typed name that matches
 * nothing offers the inline «Создать продукт «имя»» path (ProductFormDialog
 * → purchase). Both routes land the product in the table without hunting
 * through the search field's hidden create entry.
 */
export function AddToStockDialog({
  products,
  onPick,
  onCreateProduct,
  onClose,
}: {
  products: Product[];
  onPick: (productId: number) => void;
  onCreateProduct: (name: string) => void;
  onClose: () => void;
}) {
  const t = useTranslations("stock");
  const tCommon = useTranslations("common");
  const [query, setQuery] = useState("");

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("addToStockTitle")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <ProductPicker
            products={products}
            value={null}
            onSelect={(product) => {
              if (product !== null) onPick(product.id);
            }}
            onQueryChange={setQuery}
            placeholder={t("addToStockPlaceholder")}
          />
          {query.trim().length > 0 && (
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
