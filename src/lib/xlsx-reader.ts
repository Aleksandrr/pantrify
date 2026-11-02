/**
 * Minimal dependency-free XLSX reader (iteration #23: product import).
 *
 * Reads the first worksheet of an .xlsx produced by any mainstream tool:
 * walks the ZIP central directory, inflates xl/worksheets/sheet1.xml with
 * DecompressionStream("deflate-raw") (or reads stored entries) and parses
 * rows/cells with DOMParser. Only inline strings, shared strings and plain
 * numbers are handled — formulas resolve to their cached <v>.
 *
 * Iteration #67 (PayloadsAllTheThings hardening): untrusted archives get
 * defensive caps from lib/sheet-limits — file size, declared AND actual
 * inflated size (a lying central directory cannot zip-bomb the tab), total
 * inflation, sheet/row/column/cell counts, and any DTD is refused (no
 * billion-laughs). Path traversal is moot: entries are matched by exact
 * name, nothing is extracted to disk.
 */

import {
  SHEET_MAX_CELL_CHARS,
  SHEET_MAX_COLUMNS,
  SHEET_MAX_ENTRY_BYTES,
  SHEET_MAX_FILE_BYTES,
  SHEET_MAX_ROWS,
  SHEET_MAX_SHEETS,
  SHEET_MAX_TOTAL_BYTES,
  SheetReadError,
  assertPlainSpreadsheetXml,
} from "@/lib/sheet-limits";

export interface XlsxReadResult {
  sheets: { name: string; rows: string[][] }[];
}

const decoder = new TextDecoder();

interface ZipEntryInfo {
  path: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8);
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] ?? 0) |
    ((bytes[offset + 1] ?? 0) << 8) |
    ((bytes[offset + 2] ?? 0) << 16) |
    ((bytes[offset + 3] ?? 0) << 24)
  ) >>> 0;
}

/** Central directory listing (path → entry). */
function readCentralDirectory(bytes: Uint8Array): ZipEntryInfo[] {
  // Find EOCD (0x06054b50) scanning backwards — comment can follow.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= 0; i -= 1) {
    if (readU32(bytes, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("xlsx: not a zip archive (EOCD not found)");
  const count = readU16(bytes, eocd + 10);
  const directoryOffset = readU32(bytes, eocd + 16);
  const entries: ZipEntryInfo[] = [];
  let cursor = directoryOffset;
  for (let index = 0; index < count; index += 1) {
    if (readU32(bytes, cursor) !== 0x02014b50) throw new Error("xlsx: broken central directory");
    const method = readU16(bytes, cursor + 10);
    const compressedSize = readU32(bytes, cursor + 20);
    const uncompressedSize = readU32(bytes, cursor + 24);
    const nameLength = readU16(bytes, cursor + 28);
    const extraLength = readU16(bytes, cursor + 30);
    const commentLength = readU16(bytes, cursor + 32);
    const localHeaderOffset = readU32(bytes, cursor + 42);
    const path = decoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength));
    entries.push({ path, method, compressedSize, uncompressedSize, localHeaderOffset });
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Inflate with a hard output cap — a central directory can LIE about its
 *  uncompressed size, so the stream itself is counted chunk by chunk and
 *  aborted past the cap (classic overlap/lying-header zip bomb). */
async function inflateCapped(bytes: Uint8Array, cap: number, part: string): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done === true || value === undefined) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel();
      throw new SheetReadError("bomb", `xlsx: ${part} inflates past ${cap} bytes`);
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function readEntry(bytes: Uint8Array, entry: ZipEntryInfo, part: string): Promise<Uint8Array> {
  const nameLength = readU16(bytes, entry.localHeaderOffset + 26);
  const extraLength = readU16(bytes, entry.localHeaderOffset + 28);
  const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength;
  const raw = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) {
    if (raw.length > SHEET_MAX_ENTRY_BYTES) {
      throw new SheetReadError("bomb", `xlsx: ${part} is a stored bomb (${raw.length} bytes)`);
    }
    return new Uint8Array(raw);
  }
  if (entry.method === 8) return inflateCapped(raw, SHEET_MAX_ENTRY_BYTES, part);
  throw new Error(`xlsx: unsupported compression method ${entry.method}`);
}

/** Column letters → 0-based index ("A" → 0, "AA" → 26); null for garbage
 *  references (no letters) so the caller falls back to the sequential slot. */
function columnIndex(reference: string): number | null {
  const letters = reference.replace(/[0-9]/g, "");
  if (letters.length === 0) return null;
  let index = 0;
  for (const letter of letters) {
    const code = letter.charCodeAt(0);
    if (code < 65 || code > 90) return null;
    index = index * 26 + (code - 64);
    if (index > SHEET_MAX_COLUMNS) break; // early stop for "ZZZZ…" bombs
  }
  return index - 1;
}

function parseSheetXml(xml: string, shared: string[]): string[][] {
  assertPlainSpreadsheetXml(xml, "worksheet");
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("xlsx: worksheet XML parse error");
  }
  const rows: string[][] = [];
  const rowNodes = document.getElementsByTagName("row");
  if (rowNodes.length > SHEET_MAX_ROWS) {
    throw new SheetReadError("rows", `xlsx: more than ${SHEET_MAX_ROWS} rows`);
  }
  for (const rowNode of Array.from(rowNodes)) {
    const row: string[] = [];
    for (const cellNode of Array.from(rowNode.getElementsByTagName("c"))) {
      const reference = cellNode.getAttribute("r") ?? "";
      const resolved = reference.length > 0 ? columnIndex(reference) : null;
      const index = resolved === null || resolved < 0 ? row.length : resolved;
      if (index >= SHEET_MAX_COLUMNS) {
        throw new SheetReadError("columns", `xlsx: column ${reference || index} out of range`);
      }
      let value = "";
      const type = cellNode.getAttribute("t");
      if (type === "inlineStr") {
        value = cellNode.getElementsByTagName("t")[0]?.textContent ?? "";
      } else if (type === "s") {
        const v = cellNode.getElementsByTagName("v")[0]?.textContent ?? "0";
        value = shared[Number(v)] ?? "";
      } else {
        value = cellNode.getElementsByTagName("v")[0]?.textContent ?? "";
      }
      if (value.length > SHEET_MAX_CELL_CHARS) {
        throw new SheetReadError("cell", `xlsx: cell ${reference} longer than ${SHEET_MAX_CELL_CHARS} chars`);
      }
      row[index] = value;
    }
    // Dense the sparse row (holes → "").
    const width = row.reduce((max, cell, index) => (cell !== undefined ? Math.max(max, index + 1) : max), 0);
    rows.push(Array.from({ length: width }, (_, index) => row[index] ?? ""));
  }
  return rows;
}

function parseSharedStrings(xml: string): string[] {
  assertPlainSpreadsheetXml(xml, "sharedStrings");
  const document = new DOMParser().parseFromString(xml, "application/xml");
  return Array.from(document.getElementsByTagName("si")).map((node) => node.textContent ?? "");
}

/** Workbook sheet order: xl/workbook.xml → r:id → xl/_rels/workbook.xml.rels. */
function sheetOrder(workbookXml: string, relsXml: string): { name: string; target: string }[] {
  const document = new DOMParser().parseFromString(workbookXml, "application/xml");
  const sheets = Array.from(document.getElementsByTagName("sheet"));
  const rels = new DOMParser().parseFromString(relsXml, "application/xml");
  const targetById = new Map<string, string>();
  for (const rel of Array.from(rels.getElementsByTagName("Relationship"))) {
    targetById.set(rel.getAttribute("Id") ?? "", rel.getAttribute("Target") ?? "");
  }
  return sheets.map((sheet) => {
    const id = sheet.getAttribute("r:id") ?? sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") ?? "";
    let target = targetById.get(id) ?? "";
    if (target.startsWith("/xl/")) target = target.slice(1);
    else if (!target.startsWith("xl/")) target = `xl/${target}`;
    return { name: sheet.getAttribute("name") ?? "Sheet", target };
  });
}

export async function readXlsx(file: Blob): Promise<XlsxReadResult> {
  if (file.size > SHEET_MAX_FILE_BYTES) {
    throw new SheetReadError("size", `xlsx: file larger than ${SHEET_MAX_FILE_BYTES} bytes`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = readCentralDirectory(bytes);
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));

  // Total-inflation budget across every part we read (workbook, shared
  // strings, worksheets) — a many-sheets archive cannot nibble past the cap.
  let inflatedTotal = 0;
  const readPart = async (entry: { path: string; compressedSize: number; uncompressedSize: number; method: number; localHeaderOffset: number }): Promise<Uint8Array> => {
    if (entry.uncompressedSize > SHEET_MAX_ENTRY_BYTES) {
      throw new SheetReadError("bomb", `xlsx: ${entry.path} declares more than ${SHEET_MAX_ENTRY_BYTES} bytes`);
    }
    const data = await readEntry(bytes, entry, entry.path);
    inflatedTotal += data.length;
    if (inflatedTotal > SHEET_MAX_TOTAL_BYTES) {
      throw new SheetReadError("bomb", `xlsx: archive inflates past ${SHEET_MAX_TOTAL_BYTES} bytes total`);
    }
    return data;
  };

  const workbookEntry = byPath.get("xl/workbook.xml");
  if (workbookEntry === undefined) throw new Error("xlsx: xl/workbook.xml not found");
  const workbookXml = decoder.decode(await readPart(workbookEntry));
  assertPlainSpreadsheetXml(workbookXml, "workbook");

  const relsEntry = byPath.get("xl/_rels/workbook.xml.rels");
  const relsXml = relsEntry !== undefined ? decoder.decode(await readPart(relsEntry)) : "";
  const order = sheetOrder(workbookXml, relsXml);

  const sharedEntry = byPath.get("xl/sharedStrings.xml");
  const shared = sharedEntry !== undefined ? parseSharedStrings(decoder.decode(await readPart(sharedEntry))) : [];

  const sheets: { name: string; rows: string[][] }[] = [];
  for (const { name, target } of order) {
    if (sheets.length >= SHEET_MAX_SHEETS) break;
    const entry = byPath.get(target);
    if (entry === undefined) continue;
    const xml = decoder.decode(await readPart(entry));
    sheets.push({ name, rows: parseSheetXml(xml, shared) });
  }
  if (sheets.length === 0) throw new Error("xlsx: no worksheets found");
  return { sheets };
}
