/**
 * Minimal dependency-free CSV reader (iteration #24: product import from CSV).
 *
 * Complements readXlsx with the SAME result shape, so the import dialog feeds
 * either file type into one pipeline (header mapping, preview, mass create).
 * Handles the CSV real Russian Excel produces: ";" delimiter, Windows-1251
 * encoding, quoted fields with embedded delimiters/newlines/"" escapes,
 * UTF-8 BOM and CRLF line endings. 0 new dependencies (RULES.md 4.2).
 */

import type { XlsxReadResult } from "@/lib/xlsx-reader";
import {
  SHEET_MAX_CELL_CHARS,
  SHEET_MAX_COLUMNS,
  SHEET_MAX_FILE_BYTES,
  SHEET_MAX_ROWS,
  SheetReadError,
} from "@/lib/sheet-limits";

/** Decode CSV bytes: UTF-8 (with or without BOM), falling back to
 *  Windows-1251 when the bytes are not valid UTF-8 — Russian Excel's
 *  default encoding. TextDecoder ships the label in every current
 *  browser and in Node with full ICU. */
function decodeCsv(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

/** Pick the delimiter of the first physical line by occurrence count outside
 *  quoted fields (";" vs "," vs tab); "," is the RFC 4180 fallback. */
function detectDelimiter(text: string): string {
  let inQuotes = false;
  const counts: Record<string, number> = { ";": 0, ",": 0, "\t": 0 };
  for (const char of text) {
    if (char === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (char === "\n" || char === "\r")) break;
    else if (!inQuotes && counts[char] !== undefined) counts[char] += 1;
  }
  const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  return best !== undefined && best[1] > 0 ? best[0] : ",";
}

/** RFC 4180-style state machine: quoted fields may embed the delimiter,
 *  newlines and doubled quotes ("" → "). CRLF / CR / LF all end rows;
 *  a trailing newline does not produce an empty last row. Iteration #67:
 *  capped — a hostile or runaway file fails fast instead of allocating
 *  unbounded arrays (row / column / cell limits from lib/sheet-limits). */
function parseRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const finishField = (): void => {
    if (field.length > SHEET_MAX_CELL_CHARS) {
      throw new SheetReadError("cell", `csv: cell longer than ${SHEET_MAX_CELL_CHARS} chars`);
    }
    row.push(field);
    field = "";
  };
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === undefined) continue;
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      finishField();
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      finishField();
      if (row.length === 1 && row[0] === "" && index >= text.length - 1) {
        // Trailing newline — not an empty row.
        row = [];
        continue;
      }
      if (row.length > SHEET_MAX_COLUMNS) {
        throw new SheetReadError("columns", `csv: more than ${SHEET_MAX_COLUMNS} columns`);
      }
      rows.push(row);
      if (rows.length > SHEET_MAX_ROWS) {
        throw new SheetReadError("rows", `csv: more than ${SHEET_MAX_ROWS} rows`);
      }
      row = [];
    } else {
      field += char;
    }
  }
  if (field.length > 0 || row.length > 0) {
    finishField();
    if (row.length > SHEET_MAX_COLUMNS) {
      throw new SheetReadError("columns", `csv: more than ${SHEET_MAX_COLUMNS} columns`);
    }
    rows.push(row);
  }
  return rows;
}

/** Read a CSV file as the first (and only) sheet, rows of string cells. */
export async function readCsv(file: Blob): Promise<XlsxReadResult> {
  if (file.size > SHEET_MAX_FILE_BYTES) {
    throw new SheetReadError("size", `csv: file larger than ${SHEET_MAX_FILE_BYTES} bytes`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const text = decodeCsv(bytes);
  if (text.trim().length === 0) return { sheets: [{ name: "CSV", rows: [] }] };
  return { sheets: [{ name: "CSV", rows: parseRows(text, detectDelimiter(text)) }] };
}
