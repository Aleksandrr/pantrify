"use client";

import { AlertTriangle, Search, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useProducts, useStockLog, useUndoTransaction } from "./use-stock";
import { TransactionTypeBadge, transactionTypeLabelKey } from "./stock-ui";
import { formatDateTime, formatSignedAmount } from "@/lib/format";
import { downloadCsv } from "@/lib/csv";
import { downloadXlsx, type XlsxSheet } from "@/lib/xlsx";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useDecimalPlaces } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { LabeledSelect } from "@/components/list/list-filters";
import { ListView, useColumnFilters, type ListColumn } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const locale = useLocale();
  const { data: log, isLoading, isError, error, refetch } = useStockLog();
  const { data: products } = useProducts();
  const undo = useUndoTransaction();
  const decimals = useDecimalPlaces();
  const { can } = usePermissions();
  const canUndo = can("STOCK_EDIT");

  const [search, setSearch] = useState("");
  const [type, setType] = useState<string>("all");

  const prefs = useListPrefs("journal");
  const tList = useTranslations("list");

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
      });
  }, [log, type, search, productName]);

  // Column filters (iteration #23): «Товар» and «Тип» inputs under the table
  // headers — the reader scans for a name or a transaction kind without
  // knowing the select vocabulary. Card/compact modes keep the search box.
  // Iteration #37: every header sorts on click (Кол-во — by the SIGNED
  // amount, exactly what the column shows).
  const columns: ListColumn<(typeof entries)[number]>[] = [
    {
      header: t("colProduct"),
      filterText: (entry) => productName(entry.product_id),
      sortValue: (entry) => productName(entry.product_id),
      cell: (entry) => (
        <button
          type="button"
          className="max-w-56 truncate text-left text-sm font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          onClick={() => onOpenProduct(entry.product_id)}
        >
          {productName(entry.product_id)}
        </button>
      ),
    },
    {
      header: t("colAmount"),
      className: "text-right",
      sortValue: (entry) => (entry.transaction_type === "consume" ? -entry.amount : entry.amount),
      cell: (entry) => (
        <span className="text-sm font-semibold tabular-nums">
          {formatSignedAmount(
            entry.transaction_type === "consume" ? -entry.amount : entry.amount,
            locale,
            decimals.amounts,
          )}
        </span>
      ),
    },
    {
      header: t("colType"),
      filterText: (entry) => t(transactionTypeLabelKey(entry.transaction_type)),
      sortValue: (entry) => t(transactionTypeLabelKey(entry.transaction_type)),
      cell: (entry) => <TransactionTypeBadge type={entry.transaction_type} />,
    },
    {
      header: t("colTime"),
      sortValue: (entry) => entry.row_created_timestamp,
      cell: (entry) => (
        <time dateTime={entry.row_created_timestamp.replace(" ", "T")} className="text-xs tabular-nums text-muted-foreground">
          {formatDateTime(entry.row_created_timestamp, locale)}
        </time>
      ),
      hiddenOnMobile: true,
    },
    {
      header: "",
      className: "w-20",
      cell: (entry) =>
        canUndo && !entry.undone && entry.transaction_id !== null ? (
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
        ) : null,
    },
  ];

  const { filtered, filters } = useColumnFilters(entries, columns);
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(filtered, columns);
  // Selection (iteration #25): export the checked rows as XLSX/CSV. The
  // resetKey covers every filter — hiding rows drops the selection instead
  // of keeping it invisibly (the stock pattern). Sorting keeps it (nothing
  // is hidden) but re-pages, like the stock list.
  const selection = useListSelection<(typeof entries)[number]>(
    (entry) => entry.id,
    `${search}|${type}|${JSON.stringify(filters.values)}`,
  );
  const paged = usePagedItems(sorted, prefs.pageSize, `${search}|${type}|${JSON.stringify(filters.values)}|${sortKey}`);

  // Export the selected journal rows: the same four columns as the reports
  // dialog, so the two exports stay interchangeable.
  const selectedRows = (): (typeof entries)[number][] =>
    filtered.filter((entry) => selection.isSelected(entry));
  const exportSheets = (): XlsxSheet[] => {
    const headers = [t("colProduct"), t("colAmount"), t("colType"), t("colTime")];
    const rows = selectedRows().map((entry) => [
      productName(entry.product_id),
      entry.transaction_type === "consume" ? -entry.amount : entry.amount,
      t(transactionTypeLabelKey(entry.transaction_type)),
      entry.row_created_timestamp,
    ]);
    return [{ name: t("title").slice(0, 31), rows: [headers, ...rows] }];
  };
  const exportFileName = (): string => `${t("title")} ${new Date().toISOString().slice(0, 10)}`;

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
        <LabeledSelect
          label={t("colType")}
          value={type}
          onChange={setType}
          options={TYPE_FILTERS.filter((filter) => filter.value !== "all").map((filter) => ({
            value: filter.value,
            label: t(filter.labelKey),
          }))}
          allLabel={t("typeAll")}
          className="sm:w-44"
        />
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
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
        <div className="space-y-3">
          <BulkActionBar
            count={selection.count}
            onClear={selection.clear}
            onExport={() => {
              void downloadXlsx(exportSheets(), exportFileName());
              selection.clear();
            }}
            onExportCsv={() => {
              const sheet = exportSheets()[0];
              if (sheet !== undefined) downloadCsv(sheet.rows, exportFileName());
              selection.clear();
            }}
          />
          <ListView
            mode={prefs.mode === "cards" ? "cards" : prefs.mode}
            items={paged.pageItems}
            columns={columns}
            columnFilters={filters}
            sort={sort}
            onSortToggle={toggleSort}
            selectionAdapter={{
              selection,
              pageItems: paged.pageItems,
              rowLabel: (entry) => productName(entry.product_id),
              selectAllLabel: tList("selectAll"),
            }}
            keyOf={(entry) => entry.id}
            ariaLabel={t("title")}
            renderCard={(entry) => (
              <JournalRowContent
                entry={entry}
                productName={productName}
                locale={locale}
                decimals={decimals.amounts}
                canUndo={canUndo}
                isPending={undo.isPending}
                onUndo={() => undo.mutate(entry.transaction_id ?? "")}
                onOpenProduct={onOpenProduct}
              />
            )}
            renderCompact={(entry) => (
              <JournalRowContent
                entry={entry}
                productName={productName}
                locale={locale}
                decimals={decimals.amounts}
                canUndo={canUndo}
                isPending={undo.isPending}
                onUndo={() => undo.mutate(entry.transaction_id ?? "")}
                onOpenProduct={onOpenProduct}
                compact
              />
            )}
          />
          <ListPagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPage={paged.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
        </div>
      )}
    </div>
  );
}

function JournalRowContent({
  entry,
  productName,
  locale,
  decimals,
  canUndo,
  isPending,
  onUndo,
  onOpenProduct,
  compact = false,
}: {
  entry: {
    id: number;
    product_id: number;
    amount: number;
    transaction_type: string;
    transaction_id: string | null;
    row_created_timestamp: string;
    spoiled: boolean;
    undone: boolean;
  };
  productName: (id: number) => string;
  locale: string;
  decimals: number;
  canUndo: boolean;
  isPending: boolean;
  onUndo: () => void;
  onOpenProduct: (productId: number) => void;
  compact?: boolean;
}) {
  const tCommon = useTranslations("common");
  return (
    <>
      <div className={cn("min-w-0 flex-1", entry.undone && "opacity-50")}>
        <div className="flex flex-wrap items-baseline gap-x-2">
          <button
            type="button"
            className={cn(
              "truncate text-sm font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
              compact ? "" : "sm:text-sm",
            )}
            onClick={() => onOpenProduct(entry.product_id)}
          >
            {productName(entry.product_id)}
          </button>
          <span className="text-sm font-semibold tabular-nums">
            {formatSignedAmount(
              entry.transaction_type === "consume" ? -entry.amount : entry.amount,
              locale,
              decimals,
            )}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          <TransactionTypeBadge type={entry.transaction_type} />
          <time dateTime={entry.row_created_timestamp.replace(" ", "T")}>
            {formatDateTime(entry.row_created_timestamp, locale)}
          </time>
          {entry.spoiled && <AlertTriangle className="size-3.5 text-destructive" aria-hidden />}
        </div>
      </div>
      {canUndo && !entry.undone && entry.transaction_id !== null && (
        <Button
          size="sm"
          variant="ghost"
          className="shrink-0"
          disabled={isPending}
          onClick={onUndo}
          aria-label="undo"
        >
          <Undo2 className="mr-1 size-4" aria-hidden />
          <span className="hidden sm:inline">{tCommon("undo")}</span>
        </Button>
      )}
    </>
  );
}
