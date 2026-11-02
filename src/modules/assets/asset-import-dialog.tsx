"use client";

import { FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { saveUserobject } from "@/lib/grocy";
import { readXlsx } from "@/lib/xlsx-reader";
import { readCsv } from "@/lib/csv-reader";
import { SheetReadError, type SheetReadErrorKind } from "@/lib/sheet-limits";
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
 *
 * Iteration #67: duplicates are a MODE, not a verdict — skip (the classic
 * behavior) or update: the export→edit→import round trip works now (the
 * «Запись» cell matches the existing record, values are PUT onto it; an
 * empty cell clears its field, the last row in the file wins). Reader
 * failures from the defensive caps (lib/sheet-limits) surface localized.
 */

/** Message keys per issue kind — literals keep the typed dictionary check. */
const ISSUE_KEYS = {
  number: "assetImportBadNumber",
  int: "assetImportBadInt",
  date: "assetImportBadDate",
  datetime: "assetImportBadDatetime",
  checkbox: "assetImportBadCheckbox",
  option: "assetImportBadOption",
  link: "assetImportBadLink",
} as const satisfies Record<AssetImportIssueKind, string>;

/** Reader-limit failures (lib/sheet-limits) → localized messages. */
const READER_KEYS = {
  size: "assetImportTooLarge",
  bomb: "assetImportBomb",
  rows: "assetImportTooManyRows",
  columns: "assetImportTooManyColumns",
  cell: "assetImportTooLongCell",
  xml: "assetImportDtd",
} as const satisfies Record<SheetReadErrorKind, string>;

const PREVIEW_LIMIT = 50;

/** Title-column headers recognized in the sheet: the ACTIVE locale's
 *  colRecordTitle plus the other shipped locale's spelling — an ru export
 *  re-imports under an en UI and vice versa (bilingual matching, the
 *  product-import HEADER_MATCHERS precedent). */
const TITLE_HEADERS = ["Запись", "Record"] as const;

/** What to do with rows whose «Запись» matches an existing record. */
type DuplicateMode = "skip" | "update";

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
  const [mode, setMode] = useState<DuplicateMode>("skip");
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number } | null>(null);

  // Dedup key: raw stored value of the section's title field (what the import
  // writes), lowercased. Records without a title never collide.
  const titleField = useMemo(() => importTitleField(fields), [fields]);
  const existingTitles = useMemo(() => {
    if (titleField === null) return new Set<string>();
    const keys = existingRows
      .map((row) => (row.values[titleField.name] ?? "").trim().toLowerCase())
      .filter((value) => value.length > 0);
    return new Set(keys);
  }, [titleField, existingRows]);

  // Update mode: title key → the record to PUT onto (first match wins).
  const existingIdByTitle = useMemo(() => {
    const map = new Map<string, number>();
    if (titleField === null) return map;
    for (const row of existingRows) {
      const key = (row.values[titleField.name] ?? "").trim().toLowerCase();
      if (key.length > 0 && !map.has(key)) map.set(key, row.id);
    }
    return map;
  }, [titleField, existingRows]);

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
      if (cause instanceof SheetReadError) {
        setFailure(t(READER_KEYS[cause.kind]));
      } else {
        setFailure(cause instanceof Error ? cause.message : tCommon("error"));
      }
    }
  };

  const pendingRows = (plan?.rows ?? []).filter(
    (row) => row.status === "new" || (mode === "update" && row.status === "duplicate"),
  );
  const duplicates = (plan?.rows ?? []).filter((row) => row.status === "duplicate").length;
  const errors = (plan?.rows ?? []).filter((row) => row.status === "error").length;

  const run = async (): Promise<void> => {
    if (pendingRows.length === 0 || plan === null) return;
    setBusy(true);
    setFailure(null);
    let created = 0;
    let updated = 0;
    try {
      // Rows go in FILE order: a within-file duplicate updates the record
      // the earlier row just created/updated (the last row wins).
      const runIds = new Map<string, number>();
      for (const row of pendingRows) {
        let targetId: number | null = null;
        if (row.status === "duplicate") {
          const key = row.title.trim().toLowerCase();
          targetId = existingIdByTitle.get(key) ?? runIds.get(key) ?? null;
          if (targetId === null) {
            // The earlier same-titled row errored — nothing to update yet.
            continue;
          }
        }
        const savedId = await saveUserobject({
          id: targetId,
          userentityId: entity.id,
          userentityName: entity.name,
          values: row.values,
        });
        if (targetId === null) {
          created += 1;
        } else {
          updated += 1;
        }
        if (row.title.trim().length > 0) {
          runIds.set(row.title.trim().toLowerCase(), savedId);
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["grocy"] });
      // «Пропущено» mirrors the pre-#67 semantics: everything that did not
      // go in — duplicates in skip mode, error rows, unmatched updates.
      setResult({ created, updated, skipped: plan.rows.length - created - updated });
    } catch (cause) {
      setFailure(translateGrocyError(cause, tCommon));
      if (created + updated > 0) setResult({ created, updated, skipped: pendingRows.length - created - updated });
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
              {/* Duplicate mode (iteration #67): skip is safe-by-default;
                  update makes export→edit→import a working round trip. */}
              <div className="space-y-1">
                <p className="text-xs font-medium text-muted-foreground" aria-hidden>
                  {t("assetImportDuplicatesLabel")}
                </p>
                <div className="flex gap-1.5" role="group" aria-label={t("assetImportDuplicatesLabel")}>
                  {(["skip", "update"] as const).map((option) => (
                    <Button
                      key={option}
                      type="button"
                      size="sm"
                      variant={mode === option ? "default" : "outline"}
                      aria-pressed={mode === option}
                      disabled={busy}
                      onClick={() => setMode(option)}
                      className="h-7"
                    >
                      {t(option === "skip" ? "assetImportDuplicatesSkip" : "assetImportDuplicatesUpdate")}
                    </Button>
                  ))}
                </div>
                {mode === "update" && (
                  <p className="text-xs text-muted-foreground">{t("assetImportUpdateHint")}</p>
                )}
              </div>

              <p className="text-sm text-muted-foreground" role="status">
                {mode === "update"
                  ? t("assetImportSummaryUpdate", {
                      total: plan.rows.length,
                      new: pendingRows.length - duplicates,
                      updates: duplicates,
                      errors,
                    })
                  : t("assetImportSummary", {
                      total: plan.rows.length,
                      new: pendingRows.length,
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
                            ? mode === "update"
                              ? t("assetImportWillUpdate")
                              : t("assetImportDuplicate")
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
              {mode === "update" || result.updated > 0
                ? t("assetImportDoneUpdate", {
                    created: result.created,
                    updated: result.updated,
                    skipped: result.skipped,
                  })
                : t("assetImportDone", { created: result.created, skipped: result.skipped })}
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
          <Button type="button" disabled={busy || pendingRows.length === 0 || result !== null} onClick={() => void run()}>
            {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden /> : null}
            {t("assetImportCreate", { count: pendingRows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
