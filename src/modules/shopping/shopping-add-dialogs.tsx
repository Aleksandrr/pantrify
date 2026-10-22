"use client";

/**
 * Инлайн-добавление в список покупок (разрез shopping-dialogs.tsx, итерация #27).
 */

import { PackagePlus, Plus, StickyNote } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useAddShoppingItem } from "./use-shopping";
import { useLocations, useProductGroups, useQuantityUnits } from "@/modules/stock/use-stock";
import { useProductConversions } from "@/modules/master-data/use-master-data";
import type { Product } from "@/lib/grocy/schemas/product";
import { ProductFormDialog } from "@/modules/master-data/master-data-dialogs";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Input } from "@/components/ui/input";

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
