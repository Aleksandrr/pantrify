import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import {
  isFileUserfield,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { importTitleField } from "./asset-import";
import type { XlsxCell } from "@/lib/xlsx";

/**
 * XLSX export of custom asset records (iteration #67 — «все поля, не только
 * видимые»): the «Запись» title column plus EVERY field of the section, in
 * display order — not just the up-to-4 "show as column" fields the table
 * renders (the pre-#67 export silently dropped everything hidden).
 *
 * Round-trip contract with asset-import.ts: non-file fields export their RAW
 * storage values (numbers unformatted, dates ISO, checklist joined as
 * stored, link-with-title as its JSON) so an edited export re-imports
 * losslessly — the import's normalizeImportValue parses every one of these
 * forms back. Display formatting (currency sign, link title) is deliberately
 * NOT applied: a formatted «3 500,00 $» cell would not survive the round
 * trip. File/image fields export the human-readable file name only — bytes
 * cannot ride a sheet, and the import reports such columns as skipped.
 */

/** Build the export sheet rows: header + one row per record. `titleHeader`
 *  is the active locale's «Запись»/"Record" spelling (colRecordTitle). */
export function buildAssetExportRows(
  fields: readonly Userfield[],
  rows: readonly { id: number; values: Record<string, string> }[],
  titleHeader: string,
  fallbackTitle: (id: number) => string,
): XlsxCell[][] {
  const titleField = importTitleField(fields);
  // Every field except the title one rides the «Запись» column; file/image
  // fields stay in (as names) so the sheet lists everything the section has.
  const exportFields = fields.filter((field) => field !== titleField);
  const header: XlsxCell[] = [titleHeader, ...exportFields.map((field) => field.caption)];
  const body: XlsxCell[][] = rows.map((row) => [
    titleField !== null
      ? row.values[titleField.name] ?? ""
      : fallbackTitle(row.id),
    ...exportFields.map((field) =>
      isFileUserfield(field)
        ? formatUserfieldValue(field, row.values[field.name] ?? "")
        : row.values[field.name] ?? "",
    ),
  ]);
  return [header, ...body];
}
