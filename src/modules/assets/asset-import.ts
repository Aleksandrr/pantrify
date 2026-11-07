import {
  formatLinkValue,
  isFileUserfield,
  joinChecklistValue,
  parseLinkValue,
  splitChecklistValue,
  userfieldOptions,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { isSafeHref } from "@/lib/safe-href";

/**
 * Import of custom asset records from XLSX / CSV (iteration #66) — the pure
 * half of the feature (no React, no i18n, no I/O): column mapping against
 * the section's userfields, per-type validation/normalization into Grocy's
 * storage formats and duplicate detection by the section's title field.
 * The dialog (asset-import-dialog.tsx) owns files, messages and the save
 * loop — mirroring the product import (iterations #23/#24).
 *
 * Iteration #67 (PayloadsAllTheThings hardening): every cell is sanitized
 * before it reaches anything — C0 control noise (except \t\n\r) and lone
 * surrogates are stripped (they cannot ride into the database/JSON); link
 * and link-with-title values are refused unless their scheme is inert
 * (javascript:/data:/vbscript: never import — see lib/safe-href). Formula
 * payloads (=cmd|… , +1, @SUM) stay plain text: React escapes the preview,
 * the XLSX export writes inline strings (never formulas) and the CSV export
 * guards with a leading apostrophe (iteration #30).
 *
 * Mapping rules (one pipeline for our own exports and hand-made sheets):
 * - a header cell equal to a field CAPTION (case-insensitive) maps to it;
 * - the export's title column header (colRecordTitle) maps to the title
 *   field — the first "show as column" field, exactly what recordTitle
 *   renders (lifecycle-logic); the dialog passes BOTH shipped locales'
 *   spellings («Запись»/"Record") so an ru export re-imports under an en UI
 *   (the product import's bilingual HEADER_MATCHERS precedent);
 * - file/image columns are reported as skipped (bytes cannot ride a sheet);
 * - when nothing matches at all, the first column falls back to the title
 *   field (the product-import precedent);
 * - unknown headers are reported as unmapped.
 */

/** Error kinds surfaced through i18n in the dialog. */
export type AssetImportIssueKind =
  | "number"
  | "int"
  | "date"
  | "datetime"
  | "checkbox"
  | "option"
  | "link";

/** One rejected cell: which field, which raw value, why. */
export interface AssetImportIssue {
  kind: AssetImportIssueKind;
  /** Field caption for the message. */
  field: string;
  /** Raw cell text (trimmed) for the message. */
  value: string;
}

export type AssetImportStatus = "new" | "duplicate" | "error";

export interface AssetImportRow {
  /** 1-based sheet row number (header included) — the user's coordinate in the file. */
  rowNumber: number;
  /** Normalized title-field value ("" when the section has no title field or the cell is empty). */
  title: string;
  /** Normalized storage values of the mapped fields (valid fields only; error rows are never imported). */
  values: Record<string, string>;
  status: AssetImportStatus;
  issues: AssetImportIssue[];
}

export interface AssetImportColumnMapping {
  /** Column index → field (file/image fields are never included). */
  fields: Map<number, Userfield>;
  /** Header cells that matched no field (reported, skipped). */
  unmapped: string[];
  /** Captions of file/image fields whose columns are skipped. */
  fileSkipped: string[];
}

export interface AssetImportPlan {
  rows: AssetImportRow[];
  unmapped: string[];
  fileSkipped: string[];
}

/** The title field of a section — mirrors recordTitle (lifecycle-logic):
 *  the first "show as column" field; a checkbox first column yields no
 *  title (recordTitle would fall back to «Запись {id}»). */
export function importTitleField(fields: readonly Userfield[]): Userfield | null {
  const columnFields = fields.filter((field) => field.show_as_column_in_tables === true);
  const first = columnFields[0];
  if (first === undefined || first.type === "checkbox") return null;
  return first;
}

/** Header → field mapping (see the module comment for the rules). */
export function mapImportColumns(
  header: readonly string[],
  fields: readonly Userfield[],
  titleHeaders: readonly string[],
): AssetImportColumnMapping {
  const importable = new Map<string, Userfield>();
  const fileFields = new Set<string>();
  for (const field of fields) {
    const key = field.caption.trim().toLowerCase();
    if (key.length === 0) continue;
    if (isFileUserfield(field)) {
      fileFields.add(key);
    } else if (!importable.has(key)) {
      importable.set(key, field);
    }
  }
  const titleKeys = new Set(
    titleHeaders.map((raw) => raw.trim().toLowerCase()).filter((key) => key.length > 0),
  );
  const titleField = importTitleField(fields);

  const mapping = new Map<number, Userfield>();
  const unmapped: string[] = [];
  const fileSkipped: string[] = [];
  const used = new Set<string>();
  for (const [index, raw] of header.entries()) {
    const text = raw.trim();
    if (text.length === 0) continue;
    const key = text.toLowerCase();
    const byCaption = importable.get(key);
    if (byCaption !== undefined && !used.has(byCaption.name)) {
      mapping.set(index, byCaption);
      used.add(byCaption.name);
      continue;
    }
    if (fileFields.has(key)) {
      fileSkipped.push(text);
      continue;
    }
    if (
      titleField !== null &&
      titleKeys.has(key) &&
      !used.has(titleField.name)
    ) {
      mapping.set(index, titleField);
      used.add(titleField.name);
      continue;
    }
    unmapped.push(text);
  }
  // Positional fallback (product-import precedent): nothing matched —
  // the first column is the title. An empty header (a headerless sheet)
  // falls here too — its first DATA column takes the title field.
  if (mapping.size === 0 && fileSkipped.length === 0 && titleField !== null) {
    mapping.set(0, titleField);
  }
  return { fields: mapping, unmapped, fileSkipped };
}

export type ImportValueResult = { ok: true; value: string } | { ok: false; kind: AssetImportIssueKind };

/** An unpaired surrogate (hostile encoding, CESU-8 garbage) replaced by
 *  U+FFFD — lone surrogates break JSON consumers server-side. */
const LONE_SURROGATES = /(?:[\uD800-\uDBFF](?![\uDC00-\uDFFF]))|(?:(?<![\uD800-\uDBFF])[\uDC00-\uDFFF])/g;

/** Hostile-cell hygiene (iteration #67): C0 control characters except
 *  \t\n\r (a NUL or line-noise byte has no business in the database; legit
 *  multiline text keeps its breaks) and lone surrogates are stripped from
 *  EVERY cell before type validation. */
function sanitizeCellText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(LONE_SURROGATES, "\uFFFD");
}

/** Numbers as sheets produce them: digits with dot or comma decimal,
 *  thousands spaces (incl. NBSP family), optional sign/exponent. */
function parseNumberLoose(value: string): number | null {
  if (value.length === 0) return null;
  const cleaned = value.replace(/[\s\u00A0\u2007\u202F]/g, "").replace(",", ".");
  // Linear-shape number regex (#68): `\d+(?:\.\d*)?` keeps the dot a literal
  // gate so a digit run has exactly one consumer — `\d+\.?\d*` re-splits the
  // same run between two quantifiers and backtracks O(n²) (measured 535 ms
  // on a hostile 32 767-char cell, scripts/redox-bench.mjs). Same language.
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(cleaned)) return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Calendar-valid y/m/d via a Date round-trip (rejects 31.02, month 13…). */
function validYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

type DateParts = { year: string; month: string; day: string };

/** ISO "YYYY-MM-DD", ru "DD.MM.YYYY" and "DD/MM/YYYY" (day-first — the
 *  locale of the app and of Russian Excel). Returns the ISO storage form. */
function parseImportDate(value: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
  const parts: DateParts | null = iso !== null
    ? { year: iso[1] ?? "", month: iso[2] ?? "", day: iso[3] ?? "" }
    : null;
  const local = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(value);
  const resolved = parts ??
    (local !== null ? { year: local[3] ?? "", month: local[2] ?? "", day: local[1] ?? "" } : null);
  if (resolved === null) return null;
  const year = Number(resolved.year);
  const month = Number(resolved.month);
  const day = Number(resolved.day);
  if (!validYmd(year, month, day)) return null;
  const pad = (part: number): string => String(part).padStart(2, "0");
  return `${resolved.year}-${pad(month)}-${pad(day)}`;
}

type TimeParts = { hour: number; minute: number; second: number | null };

function parseTime(value: string): TimeParts | null {
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (match === null) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  const second = match[3] !== undefined ? Number(match[3]) : null;
  if (hour > 23 || minute > 59 || (second !== null && second > 59)) return null;
  return { hour, minute, second };
}

/** "YYYY-MM-DD[ T]HH:MM[:SS]" or "DD.MM.YYYY HH:MM[:SS]" → Grocy's storage
 *  form "YYYY-MM-DD HH:MM[:SS]" (seconds kept only when given). */
function parseImportDatetime(value: string): string | null {
  // ISO's "T" separator is normalized to a space first.
  const split = value.split(/[\sTt]+/);
  if (split.length !== 2) return null;
  const date = parseImportDate(split[0] ?? "");
  if (date === null) return null;
  const time = parseTime(split[1] ?? "");
  if (time === null) return null;
  const pad = (part: number): string => String(part).padStart(2, "0");
  return `${date} ${pad(time.hour)}:${pad(time.minute)}${time.second !== null ? `:${pad(time.second)}` : ""}`;
}

/** Case-insensitive option match, normalized to the field's exact spelling. */
function matchOption(options: readonly string[], value: string): string | null {
  const needle = value.toLowerCase();
  return options.find((option) => option.toLowerCase() === needle) ?? null;
}

const CHECKBOX_TRUE = new Set(["1", "да", "true", "yes", "y", "д", "+"]);
const CHECKBOX_FALSE = new Set(["0", "нет", "false", "no", "n", "н", "-"]);

/**
 * Validate + normalize one cell into Grocy's storage format for the field's
 * type. Text/link types pass through trimmed; numbers accept comma decimals
 * and thousands spaces; dates accept ISO and day-first local forms; preset
 * options are matched case-insensitively and must exist; checkbox accepts
 * the usual yes/no spellings (ru+en) and 1/0. Link values must carry an
 * inert scheme (or none) — javascript:/data: URIs are refused.
 */
export function normalizeImportValue(
  field: Pick<Userfield, "type" | "config" | "caption">,
  raw: string,
): ImportValueResult {
  const value = sanitizeCellText(raw).trim();
  // An empty cell means "field not filled" for every type — it never
  // blocks the row (checkbox alone defaults to Grocy's "0").
  if (value.length === 0) {
    return { ok: true, value: field.type === "checkbox" ? "0" : "" };
  }
  switch (field.type) {
    case "text-single-line":
    case "text-multi-line":
      return { ok: true, value };
    case "link": {
      // The stored value becomes a clickable href on the record card —
      // only inert schemes (or none at all) may ride in (iteration #67).
      if (!isSafeHref(value)) return { ok: false, kind: "link" };
      return { ok: true, value };
    }
    case "number-integral": {
      const parsed = parseNumberLoose(value);
      if (parsed === null) return { ok: false, kind: "number" };
      if (!Number.isInteger(parsed)) return { ok: false, kind: "int" };
      return { ok: true, value: String(parsed) };
    }
    case "number-decimal":
    case "number-currency": {
      const parsed = parseNumberLoose(value);
      if (parsed === null) return { ok: false, kind: "number" };
      return { ok: true, value: String(parsed) };
    }
    case "date": {
      const parsed = parseImportDate(value);
      return parsed === null ? { ok: false, kind: "date" } : { ok: true, value: parsed };
    }
    case "datetime": {
      const parsed = parseImportDatetime(value);
      return parsed === null ? { ok: false, kind: "datetime" } : { ok: true, value: parsed };
    }
    case "checkbox": {
      const key = value.toLowerCase();
      if (CHECKBOX_TRUE.has(key)) return { ok: true, value: "1" };
      if (CHECKBOX_FALSE.has(key)) return { ok: true, value: "0" };
      return { ok: false, kind: "checkbox" };
    }
    case "preset-list": {
      const match = matchOption(userfieldOptions(field), value);
      return match === null ? { ok: false, kind: "option" } : { ok: true, value: match };
    }
    case "preset-checklist": {
      const options = userfieldOptions(field);
      const parts = splitChecklistValue(value);
      if (parts.length === 0) return { ok: true, value: "" };
      const matched: string[] = [];
      for (const part of parts) {
        const match = matchOption(options, part);
        if (match === null) return { ok: false, kind: "option" };
        matched.push(match);
      }
      return { ok: true, value: joinChecklistValue(matched) };
    }
    case "link-with-title": {
      // A cell is either the stored JSON {"title","link"} (round-trip from
      // other tools) or a bare URL — parseLinkValue handles both. The link
      // half must carry an inert scheme (or none): it renders as an href.
      const link = parseLinkValue(value);
      if (!isSafeHref(link.link)) return { ok: false, kind: "link" };
      return { ok: true, value: formatLinkValue(link) };
    }
    default:
      // Unknown/legacy types ("dropdown-list") — raw string, never a blocker.
      return { ok: true, value };
  }
}

/**
 * One parsed sheet → the import plan. Row 0 is treated as the header when it
 * looks textual (the product-import heuristic); every data row is validated
 * cell-by-cell, deduped against existing titles (case-insensitive) and
 * against repeats within the file. Fully empty rows are dropped.
 */
export function parseAssetImportSheet(
  sheet: { rows: readonly (readonly string[])[] },
  fields: readonly Userfield[],
  existingTitles: ReadonlySet<string>,
  titleHeaders: readonly string[],
): AssetImportPlan {
  const rows = sheet.rows;
  if (rows.length === 0) return { rows: [], unmapped: [], fileSkipped: [] };
  const header = rows[0] ?? [];
  const headerLooksTextual = header.every((cell) => cell.trim().length === 0 || Number.isNaN(Number(cell)));
  const mapping = mapImportColumns(headerLooksTextual ? header : [], fields, titleHeaders);
  const dataRows = headerLooksTextual ? rows.slice(1) : rows;
  const titleField = importTitleField(fields);

  const seen = new Set<string>();
  const parsed: AssetImportRow[] = [];
  for (const [index, cells] of dataRows.entries()) {
    const rowNumber = index + (headerLooksTextual ? 2 : 1);
    const issues: AssetImportIssue[] = [];
    const values: Record<string, string> = {};
    let hasAny = false;
    for (const [columnIndex, field] of mapping.fields) {
      const raw = cells[columnIndex] ?? "";
      if (raw.trim().length > 0) hasAny = true;
      const result = normalizeImportValue(field, raw);
      if (result.ok) {
        values[field.name] = result.value;
      } else {
        issues.push({ kind: result.kind, field: field.caption, value: sanitizeCellText(raw).trim() });
      }
    }
    const titleValue = titleField !== null ? values[titleField.name] ?? "" : "";
    const titleKey = titleValue.trim().toLowerCase();
    if (!hasAny && titleKey.length === 0) continue;
    const status: AssetImportStatus = issues.length > 0
      ? "error"
      : titleKey.length > 0 && (existingTitles.has(titleKey) || seen.has(titleKey))
        ? "duplicate"
        : "new";
    if (titleKey.length > 0) seen.add(titleKey);
    parsed.push({ rowNumber, title: titleValue, values, status, issues });
  }
  return { rows: parsed, unmapped: mapping.unmapped, fileSkipped: mapping.fileSkipped };
}
