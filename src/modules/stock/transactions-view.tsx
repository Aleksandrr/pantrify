"use client";

import { AlertTriangle, Search, Undo2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useProducts, useStockLog, useUndoTransaction } from "./use-stock";
import { TransactionTypeBadge } from "./stock-ui";
import { formatDateTime, formatSignedAmount } from "@/lib/format";
import { translateGrocyError } from "@/lib/grocy/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { EmptyJournalIllustration } from "@/components/illustrations/illustrations";
import { cn } from "@/lib/utils";

const TYPE_FILTERS = [
  { value: "all", labelKey: "typeAll" },
  { value: "purchase", labelKey: "typePurchase" },
  { value: "consume", labelKey: "typeConsume" },
  { value: "inventory-correction", labelKey: "typeInventoryCorrection" },
  { value: "transfer", labelKey: "typeTransfer" },
  { value: "product-opened", labelKey: "typeProductOpened" },
] as const;

interface TransactionsViewProps {
  onOpenProduct: (productId: number) => void;
}

export function TransactionsView({ onOpenProduct }: TransactionsViewProps) {
  const t = useTranslations("transactions");
  const tCommon = useTranslations("common");
  const { data: log, isLoading, isError, error, refetch } = useStockLog();
  const { data: products } = useProducts();
  const undo = useUndoTransaction();

  const [search, setSearch] = useState("");
  const [type, setType] = useState<string>("all");

  const productName = useMemo(() => {
    const map = new Map<number, string>();
    for (const product of products ?? []) map.set(product.id, product.name);
    return (id: number) => map.get(id) ?? `#${id}`;
  }, [products]);

  const entries = useMemo(() => {
    const query = search.trim().toLowerCase();
    return [...(log ?? [])]
      .sort((a, b) => b.row_created_timestamp.localeCompare(a.row_created_timestamp))
      .filter((entry) => {
        if (type !== "all" && entry.transaction_type !== type) return false;
        if (query.length > 0 && !productName(entry.product_id).toLowerCase().includes(query)) return false;
        return true;
      })
      .slice(0, 200);
  }, [log, type, search, productName]);

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-8">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <section className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={tCommon("search")}
            className="pl-9"
            aria-label={tCommon("search")}
            type="search"
          />
        </div>
        <Select value={type} onValueChange={setType}>
          <SelectTrigger aria-label={t("typeAll")} className="sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TYPE_FILTERS.map((filter) => (
              <SelectItem key={filter.value} value={filter.value}>
                {t(filter.labelKey)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </section>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 10 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      ) : entries.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <EmptyJournalIllustration className="mx-auto h-36 w-56" />
          <p className="text-sm font-medium">{t("empty")}</p>
        </div>
      ) : (
        <ul className="space-y-1.5" aria-label={t("title")}>
          {entries.map((entry) => (
            <li
              key={entry.id}
              className={cn(
                "flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5",
                entry.undone && "opacity-50",
              )}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <button
                    type="button"
                    className="truncate text-sm font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={() => onOpenProduct(entry.product_id)}
                  >
                    {productName(entry.product_id)}
                  </button>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatSignedAmount(entry.transaction_type === "consume" ? -entry.amount : entry.amount)}
                  </span>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <TransactionTypeBadge type={entry.transaction_type} />
                  <time dateTime={entry.row_created_timestamp.replace(" ", "T")}>
                    {formatDateTime(entry.row_created_timestamp)}
                  </time>
                  {entry.spoiled && <AlertTriangle className="size-3.5 text-destructive" aria-label={t("typeConsume")} role="img" />}
                </div>
              </div>
              {!entry.undone && entry.transaction_id !== null && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0"
                  disabled={undo.isPending}
                  onClick={() => undo.mutate(entry.transaction_id ?? "")}
                >
                  <Undo2 className="mr-1 size-4" aria-hidden />
                  <span className="hidden sm:inline">{tCommon("undo")}</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

