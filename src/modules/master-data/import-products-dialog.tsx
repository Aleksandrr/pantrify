"use client";

import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createObject } from "@/lib/grocy";
import { readXlsx } from "@/lib/xlsx-reader";
import { readCsv } from "@/lib/csv-reader";
import { translateGrocyError } from "@/lib/grocy/errors";
import type { Location, ProductGroup, QuantityUnit, Product } from "@/lib/grocy/schemas/product";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Product import from XLSX / CSV (feedback iteration #23, CSV in #24): pick
 * a spreadsheet, map its columns by header (Название / Единица / Место /
 * Группа / Мин. запас / Цена — or positional: the first column is the name),
 * preview the rows and create the products in one go. Names are matched
 * case-insensitively; existing products and empty names are skipped/reported.
 */

interface ImportRow {
  name: string;
  unit: string;
  location: string;
  group: string;
  minStock: string;
  price: string;
  status: "new" | "duplicate" | "invalid";
}

const HEADER_MATCHERS: { key: keyof ImportRow; patterns: RegExp[] }[] = [
  { key: "name", patterns: [/назв|товар|наимен|name|product/i] },
  { key: "unit", patterns: [/единиц|ед\.|измер|unit/i] },
  { key: "location", patterns: [/мест|храни|location|place/i] },
  { key: "group", patterns: [/груп|категор|group|category/i] },
  { key: "minStock", patterns: [/мин|запас|minimum|min.?stock/i] },
  { key: "price", patterns: [/цена|стоим|price|cost/i] },
];

export function ImportProductsDialog({
  products,
  units,
  locations,
  groups,
  onClose,
}: {
  products: readonly Product[];
  units: readonly QuantityUnit[];
  locations: readonly Location[];
  groups: readonly ProductGroup[];
  onClose: () => void;
}) {
  const t = useTranslations("masterData");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null);

  const existingNames = new Set(products.map((product) => product.name.trim().toLowerCase()));
  const unitByName = new Map(units.map((unit) => [unit.name.toLowerCase(), unit.id]));
  const defaultUnitId = units[0]?.id;
  const locationByName = new Map(locations.map((location) => [location.name.toLowerCase(), location.id]));
  const groupByName = new Map(groups.map((group) => [group.name.toLowerCase(), group.id]));

  const parse = async (file: File): Promise<void> => {
    setFailure(null);
    setResult(null);
    try {
      // CSV (iteration #24) shares the XLSX result shape — one pipeline.
      const { sheets } = /\.csv$/i.test(file.name) ? await readCsv(file) : await readXlsx(file);
      const sheet = sheets[0];
      if (sheet === undefined || sheet.rows.length === 0) {
        setFailure(t("importEmpty"));
        setRows(null);
        return;
      }
      // Map columns by header row when it looks like words, else positional.
      const header = sheet.rows[0] ?? [];
      const headerLooksTextual = header.every((cell) => cell.trim().length === 0 || Number.isNaN(Number(cell)));
      const mapping = new Map<keyof ImportRow, number>();
      if (headerLooksTextual) {
        header.forEach((cell, index) => {
          const text = cell.trim();
          if (text.length === 0) return;
          for (const { key, patterns } of HEADER_MATCHERS) {
            if (patterns.some((pattern) => pattern.test(text)) && !mapping.has(key)) {
              mapping.set(key, index);
              break;
            }
          }
        });
      }
      if (!mapping.has("name")) mapping.set("name", 0);
      const dataRows = headerLooksTextual ? sheet.rows.slice(1) : sheet.rows;
      const parsed: ImportRow[] = dataRows
        .map((cells) => ({
          name: (cells[mapping.get("name") ?? 0] ?? "").trim(),
          unit: (cells[mapping.get("unit") ?? -1] ?? "").trim(),
          location: (cells[mapping.get("location") ?? -1] ?? "").trim(),
          group: (cells[mapping.get("group") ?? -1] ?? "").trim(),
          minStock: (cells[mapping.get("minStock") ?? -1] ?? "").trim(),
          price: (cells[mapping.get("price") ?? -1] ?? "").trim(),
          status: "new" as const,
        }))
        .filter((row) => row.name.length > 0)
        .map((row) => ({
          ...row,
          status: existingNames.has(row.name.toLowerCase()) ? "duplicate" : "new",
        }));
      setRows(parsed);
      setFileName(file.name);
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : tCommon("error"));
    }
  };

  const pending = (rows ?? []).filter((row) => row.status === "new");

  const run = async (): Promise<void> => {
    if (defaultUnitId === undefined || pending.length === 0) return;
    setBusy(true);
    setFailure(null);
    let created = 0;
    let skipped = 0;
    try {
      for (const row of pending) {
        const unitId = unitByName.get(row.unit.toLowerCase()) ?? defaultUnitId;
        const body: Record<string, unknown> = {
          name: row.name,
          qu_id_stock: unitId,
          qu_id_purchase: unitId,
          min_stock_amount: row.minStock.length > 0 ? Number(row.minStock) || 0 : 0,
        };
        const locationId = locationByName.get(row.location.toLowerCase());
        if (locationId !== undefined) body.location_id = locationId;
        const groupId = groupByName.get(row.group.toLowerCase());
        if (groupId !== undefined) body.product_group_id = groupId;
        await createObject("products", body);
        created += 1;
      }
      await queryClient.invalidateQueries({ queryKey: ["grocy"] });
      setResult({ created, skipped: (rows ?? []).length - created });
    } catch (cause) {
      setFailure(translateGrocyError(cause, tCommon));
      skipped = pending.length - created;
      if (created > 0) setResult({ created, skipped });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="size-5 text-primary" aria-hidden />
            {t("importTitle")}
          </DialogTitle>
          <DialogDescription>{t("importHint")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            aria-label={t("importPick")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) void parse(file);
            }}
          />
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => fileInput.current?.click()}>
            <FileSpreadsheet className="mr-1.5 size-4" aria-hidden />
            {fileName ?? t("importPick")}
          </Button>

          {rows !== null && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground" role="status">
                {t("importSummary", {
                  total: rows.length,
                  new: pending.length,
                  duplicates: rows.length - pending.length,
                })}
              </p>
              <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm">
                {rows.slice(0, 50).map((row, index) => (
                  <li key={`${row.name}-${index}`} className="flex items-center gap-2 px-3 py-1.5">
                    <span className="min-w-0 flex-1 truncate">{row.name}</span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[11px]",
                        row.status === "duplicate" ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary",
                      )}
                    >
                      {row.status === "duplicate" ? t("importDuplicate") : t("importNew")}
                    </span>
                  </li>
                ))}
              </ul>
              {rows.length > 50 && (
                <p className="text-xs text-muted-foreground">{t("importMore", { count: rows.length - 50 })}</p>
              )}
            </div>
          )}

          {result !== null && (
            <p className="rounded-lg border border-dashed px-3 py-2 text-sm" role="status">
              {t("importDone", { created: result.created, skipped: result.skipped })}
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
            {tCommon("close")}
          </Button>
          <Button type="button" disabled={busy || pending.length === 0} onClick={() => void run()}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : null}
            {t("importCreate", { count: pending.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
