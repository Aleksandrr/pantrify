"use client";

import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { Product } from "@/lib/grocy/schemas/product";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Lightweight searchable product picker (combobox-style): an input plus a
 * filtered listbox. Keyboard users reach options with Tab and activate them
 * with Enter/Space like regular buttons.
 */
export function ProductPicker({
  products,
  value,
  onSelect,
  placeholder,
  onQueryChange,
}: {
  products: Product[];
  value: Product | null;
  onSelect: (product: Product | null) => void;
  placeholder: string;
  /** Reports the raw search text (iteration #38): the stock «Пополнить»
   *  dialog offers «Создать продукт «query»» while nothing is selected. */
  onQueryChange?: (query: string) => void;
}) {
  const t = useTranslations("shopping");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const active = products.filter((product) => product.active);
    if (needle.length === 0) return active.slice(0, 50);
    return active.filter((product) => product.name.toLowerCase().includes(needle)).slice(0, 50);
  }, [products, query]);

  return (
    <div className="space-y-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          value={value !== null ? value.name : query}
          onChange={(event) => {
            onSelect(null);
            setQuery(event.target.value);
            onQueryChange?.(event.target.value);
          }}
          placeholder={placeholder}
          className="pl-9"
          aria-label={t("product")}
          autoComplete="off"
        />
      </div>
      {value === null && (
        <ul
          role="listbox"
          aria-label={t("product")}
          className="max-h-56 overflow-y-auto rounded-lg border"
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">{t("noProducts")}</li>
          ) : (
            filtered.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    onSelect(product);
                    setQuery("");
                  }}
                  className="w-full px-3 py-2 text-left text-sm transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  {product.name}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {value !== null && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={cn("text-sm text-muted-foreground underline-offset-4 hover:underline")}
        >
          {t("changeProduct")}
        </button>
      )}
    </div>
  );
}
