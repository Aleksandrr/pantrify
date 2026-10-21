"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, GitMerge, Loader2, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import type { Product } from "@/lib/grocy/schemas/product";
import { productSchema } from "@/lib/grocy/schemas/product";
import { copyProduct, getObject, mergeProducts } from "@/lib/grocy";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Product merge & copy (iteration #25): both POST endpoints live in
 * StockApiController and require STOCK_EDIT (gotchas №36). Copy duplicates
 * the product row as-is (same name) — the caller opens the edit dialog for
 * the copy right away so it gets renamed. Merge moves every stock booking,
 * barcode and log row into the surviving product and deletes the absorbed
 * one (no undo — same transaction shape as the chores merge, №34в).
 */

/** Copies the product and fetches the created row (so the caller can open
 *  the edit form on it — Grocy prefixes the copy “Copy of …”, a rename is due). */
export function useCopyProduct() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (productId: number): Promise<Product> => {
      const { created_object_id } = await copyProduct(productId);
      const product = await getObject("products", created_object_id, productSchema);
      void queryClient.invalidateQueries({ queryKey: ["grocy"] });
      return product;
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Merges `productToRemoveId` into `productToKeepId`. */
export function useMergeProduct() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ keepId, removeId }: { keepId: number; removeId: number }) =>
      mergeProducts(keepId, removeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["grocy"] });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Picker for the surviving product: radio list + search over the catalog. */
export function ProductMergeDialog({
  product,
  products,
  onClose,
  onMerged,
}: {
  /** The product that will be absorbed and deleted. */
  product: Product;
  /** Catalog candidates to keep (anything but the product itself). */
  products: Product[];
  onClose: () => void;
  onMerged: (keepId: number) => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const merge = useMergeProduct();

  const candidates = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products
      .filter((item) => item.id !== product.id)
      .filter((item) => needle.length === 0 || item.name.toLowerCase().includes(needle))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }, [products, product.id, query]);

  const busy = merge.isPending;

  return (
    <Dialog open onOpenChange={(open) => (!open && !busy ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <GitMerge className="size-5 text-primary" aria-hidden />
            {t("mergeTitle")}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("mergeHint", { product: product.name })}</p>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={tCommon("search")}
              aria-label={tCommon("search")}
              type="search"
              className="pl-9"
              disabled={busy}
            />
          </div>
          <div
            className="max-h-64 space-y-1.5 overflow-y-auto"
            role="radiogroup"
            aria-label={t("mergeTargetLabel")}
          >
            {candidates.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                role="radio"
                aria-checked={selected === candidate.id}
                disabled={busy}
                onClick={() => setSelected(candidate.id)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  selected === candidate.id
                    ? "border-primary/40 bg-primary/10 text-primary"
                    : "hover:bg-muted/50",
                )}
              >
                <span
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border",
                    selected === candidate.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-muted-foreground/30",
                  )}
                  aria-hidden
                >
                  {selected === candidate.id && <Check className="size-3" />}
                </span>
                <span className="min-w-0 flex-1 truncate">{candidate.name}</span>
              </button>
            ))}
            {candidates.length === 0 && (
              <p className="rounded-lg border border-dashed py-6 text-center text-sm text-muted-foreground">
                {t("mergeNoCandidates")}
              </p>
            )}
          </div>
          {merge.isError && (
            <p className="text-sm text-destructive" role="alert">
              {translateGrocyError(merge.error, tCommon)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            {tCommon("cancel")}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={selected === null || busy}
            onClick={() => {
              if (selected === null) return;
              merge.mutate(
                { keepId: selected, removeId: product.id },
                { onSuccess: () => onMerged(selected) },
              );
            }}
          >
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : null}
            {t("mergeConfirm")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
