"use client";

import { FileSpreadsheet, Loader2, Printer } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { useProducts, useStock, useStockLog } from "@/modules/stock/use-stock";
import { useShoppingItems, useShoppingLists } from "@/modules/shopping/use-shopping";
import { useUserentities } from "@/modules/master-data/use-custom-data";
import { usePermissions } from "@/modules/user/use-permissions";
import { transactionTypeLabelKey } from "@/modules/stock/stock-ui";
import { sortUserfields, type Userentity } from "@/lib/grocy/schemas/custom";
import { downloadXlsx, type XlsxSheet } from "@/lib/xlsx";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { getUserfieldDefinitions, getUserobjects, getUserobjectRows } from "@/lib/grocy";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Reports (feedback iteration #23): export the main datasets to a real .xlsx
 * (built in-house, zero dependencies — src/lib/xlsx.ts) or print a clean
 * table; the browser's «Save as PDF» covers PDF without shipping an engine.
 * Opened from the account menu on every screen; datasets are permission-gated
 * exactly like the views themselves.
 */

type ReportKind = "stock" | "shopping" | "journal" | "assets";

interface ReportModel {
  title: string;
  headers: string[];
  /** String preview of the first rows (print view). */
  preview: string[][];
  /** Sheets for the XLSX export. */
  sheets: XlsxSheet[];
}

export function ReportsDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("reports");
  const tCommon = useTranslations("common");
  const tStock = useTranslations("stock");
  const tTransactions = useTranslations("transactions");
  const { can } = usePermissions();
  const [kind, setKind] = useState<ReportKind>("stock");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [printModel, setPrintModel] = useState<ReportModel | null>(null);

  const { data: stock } = useStock();
  const { data: products } = useProducts();
  const { data: stockLog } = useStockLog();
  const { data: lists } = useShoppingLists();
  const { data: shoppingItems } = useShoppingItems();
  const { data: userentities } = useUserentities();

  const options = useMemo(() => {
    const result: { value: ReportKind; label: string }[] = [];
    if (can("STOCK")) {
      result.push({ value: "stock", label: t("kindStock") });
      result.push({ value: "journal", label: t("kindJournal") });
    }
    if (can("SHOPPINGLIST")) result.push({ value: "shopping", label: t("kindShopping") });
    if (can("MASTER_DATA_EDIT")) result.push({ value: "assets", label: t("kindAssets") });
    return result;
  }, [can, t]);

  const model = useMemo<ReportModel | null>(() => {
    if (kind === "stock") {
      const headers = [tStock("colProduct"), tStock("colAmount"), tStock("colLocation"), tStock("colDue"), tStock("colValue")];
      const rows = (stock ?? []).map((item) => [
        item.product.name,
        item.amount,
        item.product.location_id ?? "",
        item.best_before_date ?? "",
        item.value ?? 0,
      ]);
      return { title: t("kindStock"), headers, preview: rows.map(stringifyRow), sheets: [{ name: t("kindStock"), rows: [headers, ...rows] }] };
    }
    if (kind === "journal") {
      const names = new Map((products ?? []).map((product) => [product.id, product.name]));
      const headers = [tTransactions("colProduct"), tTransactions("colAmount"), tTransactions("colType"), tTransactions("colTime")];
      const rows = [...(stockLog ?? [])]
        .sort((a, b) => b.row_created_timestamp.localeCompare(a.row_created_timestamp))
        .map((entry) => [
          names.get(entry.product_id) ?? `#${entry.product_id}`,
          entry.transaction_type === "consume" ? -entry.amount : entry.amount,
          tTransactions(transactionTypeLabelKey(entry.transaction_type)),
          entry.row_created_timestamp,
        ]);
      return { title: t("kindJournal"), headers, preview: rows.map(stringifyRow), sheets: [{ name: t("kindJournal"), rows: [headers, ...rows] }] };
    }
    if (kind === "shopping") {
      const listNames = new Map((lists ?? []).map((list) => [list.id, list.name]));
      const headers = [t("colList"), t("colNote"), tTransactions("colAmount"), t("colDone")];
      const rows = (shoppingItems ?? []).map((item) => [
        listNames.get(item.shopping_list_id) ?? `#${item.shopping_list_id}`,
        item.note ?? "",
        item.amount,
        item.done === true ? t("doneYes") : "",
      ]);
      return { title: t("kindShopping"), headers, preview: rows.map(stringifyRow), sheets: [{ name: t("kindShopping"), rows: [headers, ...rows] }] };
    }
    return null;
  }, [kind, stock, stockLog, products, shoppingItems, lists, t, tStock, tTransactions]);

  const runExport = async (mode: "xlsx" | "print"): Promise<void> => {
    setError(null);
    setBusy(true);
    try {
      let sheets: XlsxSheet[];
      if (kind === "assets") {
        sheets = await buildAssetSheets(userentities ?? [], t);
      } else {
        if (model === null) return;
        sheets = model.sheets;
      }
      if (mode === "xlsx") {
        const stamp = new Date().toISOString().slice(0, 10);
        const title = kind === "assets" ? t("kindAssets") : (model?.title ?? "report");
        await downloadXlsx(sheets, `${title} ${stamp}`);
      } else {
        const first = sheets[0];
        const headers = (first?.rows[0] ?? []).map((cell) => String(cell ?? ""));
        const preview = (first?.rows.slice(1) ?? []).map((row) => row.map((cell) => String(cell ?? "")));
        setPrintModel({ title: kind === "assets" ? t("kindAssets") : (model?.title ?? ""), headers, preview, sheets });
        // Paint the print-only block first, then hand over to the browser.
        window.setTimeout(() => window.print(), 120);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : tCommon("error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileSpreadsheet className="size-5 text-primary" aria-hidden />
            {t("title")}
          </DialogTitle>
          <DialogDescription>{t("hint")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-1.5" role="radiogroup" aria-label={t("title")}>
            {options.map((option) => (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={kind === option.value}
                disabled={busy}
                onClick={() => setKind(option.value)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  kind === option.value ? "border-primary/40 bg-primary/10 text-primary" : "hover:bg-muted/50",
                )}
              >
                {option.label}
                {kind === option.value && <span className="text-xs font-normal text-muted-foreground">{t("selected")}</span>}
              </button>
            ))}
          </div>
          {kind === "journal" && (stockLog === undefined || stockLog.length === 0) && (
            <p className="text-xs text-muted-foreground">{t("journalHint")}</p>
          )}
          {kind === "assets" && (userentities ?? []).length === 0 && (
            <p className="text-xs text-muted-foreground">{t("assetsHint")}</p>
          )}
          {error !== null && (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => void runExport("print")} disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <Printer className="mr-1.5 size-4" aria-hidden />}
            {t("printPdf")}
          </Button>
          <Button type="button" onClick={() => void runExport("xlsx")} disabled={busy}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : <FileSpreadsheet className="mr-1.5 size-4" aria-hidden />}
            {t("downloadXlsx")}
          </Button>
        </div>

        {/* Print-only table (#print-report — @media print in globals.css). */}
        {printModel !== null && (
          <div id="print-report" className="hidden print:block">
            <h1 style={{ fontSize: "18px", margin: "0 0 12px" }}>{printModel.title}</h1>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
              <thead>
                <tr>
                  {printModel.headers.map((header) => (
                    <th key={header} style={{ textAlign: "left", borderBottom: "1px solid #000", padding: "4px 6px" }}>
                      {header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {printModel.preview.map((row, index) => (
                  <tr key={index}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex} style={{ borderBottom: "1px solid #ccc", padding: "4px 6px" }}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function stringifyRow(row: (string | number)[]): string[] {
  return row.map((cell) => String(cell));
}

/** One sheet per sidebar custom section: its fields as columns, records as rows. */
async function buildAssetSheets(entities: readonly Userentity[], t: ReturnType<typeof useTranslations>): Promise<XlsxSheet[]> {
  const sheets: XlsxSheet[] = [];
  for (const entity of entities) {
    if (entity.show_in_sidebar_menu !== true) continue;
    const objects = await getUserobjects();
    const own = objects.filter((object) => object.userentity_id === entity.id);
    const [definitions, rows] = await Promise.all([
      getUserfieldDefinitions(),
      getUserobjectRows(entity.name, own),
    ]);
    const fields = sortUserfields(definitions.filter((field) => field.entity === `userentity-${entity.name}`));
    const headers = [t("colRecord"), ...fields.map((field) => field.caption)];
    const body = rows.map((row) => [
      String(row.id),
      ...fields.map((field) => formatUserfieldValue(field, row.values[field.name] ?? "")),
    ]);
    sheets.push({ name: entity.caption, rows: [headers, ...body] });
  }
  return sheets;
}
