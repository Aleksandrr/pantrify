"use client";

import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { saveUserobject } from "@/lib/grocy";
import { readXlsx } from "@/lib/xlsx-reader";
import { readCsv } from "@/lib/csv-reader";
import { translateGrocyError } from "@/lib/grocy/errors";
import type { Userentity, UserobjectRow, Userfield } from "@/lib/grocy/schemas/custom";
import {
  importTitleField,
  parseAssetImportSheet,
  type AssetImportIssue,
  type AssetImportIssueKind,
  type AssetImportPlan,
  type AssetImportRow,
} from "./asset-import";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Record import for a custom asset section (iteration #66) — the UI half of
 * asset-import.ts. Mirrors the product import (iterations #23/#24): pick an
 * XLSX/CSV, see the mapped preview with per-row validation and duplicates,
 * then create the records in one go. Only valid new rows are saved; rows
 * with type errors stay in the file until fixed. Creation goes straight
 * through saveUserobject — a bulk import does not journal hundreds of
 * "field set" rows (the journal keeps edits, its own dialog writes them).
 */

/** Message keys per issue kind — literals keep the typed dictionary check. */
const ISSUE_KEYS = {
  number: "assetImportBadNumber",
  int: "assetImportBadInt",
  date: "assetImportBadDate",
  datetime: "assetImportBadDatetime",
  checkbox: "assetImportBadCheckbox",
  option: "assetImportBadOption",
} as const satisfies Record<AssetImportIssueKind, string>;

const PREVIEW_LIMIT = 50;

/** Title-column headers recognized in the sheet: the ACTIVE locale's
 *  colRecordTitle plus the other shipped locale's spelling — an ru export
 *  re-imports under an en UI and vice versa (bilingual matching, the
 *  product-import HEADER_MATCHERS precedent). */
const TITLE_HEADERS = ["Запись", "Record"] as const;

export function AssetImportDialog({
  entity,
  fields,
  rows: existingRows,
  onClose,
}: {
  entity: Userentity;
  fields: readonly Userfield[];
  rows: readonly UserobjectRow[];
  onClose: () => void;
}) {
  const t = useTranslations("assets");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<AssetImportPlan | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<{ created: number; skipped: number } | null>(null);

  // Dedup key: raw stored value of the section's title field (what the import
  // writes), lowercased. Records without a title never collide.
  const existingTitles = useMemo(() => {
    const titleField = importTitleField(fields);
    if (titleField === null) return new Set<string>();
    const keys = existingRows
      .map((row) => (row.values[titleField.name] ?? "").trim().toLowerCase())
      .filter((value) => value.length > 0);
    return new Set(keys);
  }, [fields, existingRows]);

  const parse = async (file: File): Promise<void> => {
    setFailure(null);
    setResult(null);
    try {
      // CSV shares the XLSX result shape — one pipeline (iteration #24).
      const { sheets } = /\.csv$/i.test(file.name) ? await readCsv(file) : await readXlsx(file);
      const sheet = sheets[0];
      if (sheet === undefined || sheet.rows.length === 0) {
        setPlan(null);
        setFailure(t("assetImportEmpty"));
        return;
      }
      const parsed = parseAssetImportSheet(sheet, fields, existingTitles, [
        t("colRecordTitle"),
        ...TITLE_HEADERS,
      ]);
      if (parsed.rows.length === 0) {
        setPlan(null);
        setFailure(t("assetImportEmpty"));
        return;
      }
      setPlan(parsed);
      setFileName(file.name);
    } catch (cause) {
      setPlan(null);
      setFailure(cause instanceof Error ? cause.message : tCommon("error"));
    }
  };

  const pending = (plan?.rows ?? []).filter((row) => row.status === "new");
  const duplicates = (plan?.rows ?? []).filter((row) => row.status === "duplicate").length;
  const errors = (plan?.rows ?? []).filter((row) => row.status === "error").length;

  const run = async (): Promise<void> => {
    if (pending.length === 0) return;
    setBusy(true);
    setFailure(null);
    let created = 0;
    try {
      for (const row of pending) {
        await saveUserobject({
          id: null,
          userentityId: entity.id,
          userentityName: entity.name,
          values: row.values,
        });
        created += 1;
      }
      await queryClient.invalidateQueries({ queryKey: ["grocy"] });
      setResult({ created, skipped: (plan?.rows ?? []).length - created });
    } catch (cause) {
      setFailure(translateGrocyError(cause, tCommon));
      if (created > 0) setResult({ created, skipped: pending.length - created });
    } finally {
      setBusy(false);
    }
  };

  const issueMessage = (issue: AssetImportIssue): string =>
    t(ISSUE_KEYS[issue.kind], { field: issue.field, value: issue.value });

  const rowLabel = (row: AssetImportRow): string =>
    row.title.length > 0 ? row.title : t("assetImportRow", { number: row.rowNumber });

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="size-5 text-primary" aria-hidden />
            {t("assetImportTitle")}
          </DialogTitle>
          <DialogDescription>{t("assetImportHint")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv"
            className="sr-only"
            aria-label={t("assetImportPick")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) void parse(file);
            }}
          />
          <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={() => fileInput.current?.click()}>
            <FileSpreadsheet className="mr-1.5 size-4" aria-hidden />
            {fileName ?? t("assetImportPick")}
          </Button>

          {plan !== null && (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground" role="status">
                {t("assetImportSummary", {
                  total: plan.rows.length,
                  new: pending.length,
                  duplicates,
                  errors,
                })}
              </p>
              {plan.unmapped.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("assetImportUnmapped", { columns: plan.unmapped.join(", ") })}
                </p>
              )}
              {plan.fileSkipped.length > 0 && (
                <p className="text-xs text-muted-foreground">
                  {t("assetImportFileSkipped", { columns: plan.fileSkipped.join(", ") })}
                </p>
              )}
              <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm">
                {plan.rows.slice(0, PREVIEW_LIMIT).map((row) => {
                  const firstIssue = row.issues[0];
                  return (
                    <li key={row.rowNumber} className="space-y-0.5 px-3 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">{rowLabel(row)}</span>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px]",
                            row.status === "duplicate" && "bg-muted text-muted-foreground",
                            row.status === "new" && "bg-primary/10 text-primary",
                            row.status === "error" && "bg-destructive/10 text-destructive",
                          )}
                        >
                          {row.status === "duplicate"
                            ? t("assetImportDuplicate")
                            : row.status === "error"
                              ? t("assetImportError")
                              : t("assetImportNew")}
                        </span>
                      </div>
                      {firstIssue !== undefined && (
                        <p className="text-xs text-destructive">
                          {issueMessage(firstIssue)}
                          {row.issues.length > 1 &&
                            ` ${t("assetImportIssuesMore", { count: row.issues.length - 1 })}`}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
              {plan.rows.length > PREVIEW_LIMIT && (
                <p className="text-xs text-muted-foreground">
                  {t("assetImportMore", { count: plan.rows.length - PREVIEW_LIMIT })}
                </p>
              )}
            </div>
          )}

          {result !== null && (
            <p className="rounded-lg border border-dashed px-3 py-2 text-sm" role="status">
              {t("assetImportDone", { created: result.created, skipped: result.skipped })}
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
            {t("assetImportCreate", { count: pending.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
