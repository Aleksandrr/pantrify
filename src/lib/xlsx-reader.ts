/**
 * Minimal dependency-free XLSX reader (iteration #23: product import).
 *
 * Reads the first worksheet of an .xlsx produced by any mainstream tool:
 * walks the ZIP central directory, inflates xl/worksheets/sheet1.xml with
 * DecompressionStream("deflate-raw") (or reads stored entries) and parses
 * rows/cells with DOMParser. Only inline strings, shared strings and plain
 * numbers are handled — formulas resolve to their cached <v>.
 */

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

async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

async function readEntry(bytes: Uint8Array, entry: ZipEntryInfo): Promise<Uint8Array> {
  const nameLength = readU16(bytes, entry.localHeaderOffset + 26);
  const extraLength = readU16(bytes, entry.localHeaderOffset + 28);
  const dataStart = entry.localHeaderOffset + 30 + nameLength + extraLength;
  const raw = bytes.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) return new Uint8Array(raw);
  if (entry.method === 8) return inflateRaw(raw);
  throw new Error(`xlsx: unsupported compression method ${entry.method}`);
}

/** Column letters → 0-based index ("A" → 0, "AA" → 26). */
function columnIndex(reference: string): number {
  const letters = reference.replace(/[0-9]/g, "");
  let index = 0;
  for (const letter of letters) {
    index = index * 26 + (letter.charCodeAt(0) - 64);
  }
  return index - 1;
}

function parseSheetXml(xml: string, shared: string[]): string[][] {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.getElementsByTagName("parsererror").length > 0) {
    throw new Error("xlsx: worksheet XML parse error");
  }
  const rows: string[][] = [];
  const rowNodes = document.getElementsByTagName("row");
  for (const rowNode of Array.from(rowNodes)) {
    const row: string[] = [];
    for (const cellNode of Array.from(rowNode.getElementsByTagName("c"))) {
      const reference = cellNode.getAttribute("r") ?? "";
      const index = reference.length > 0 ? columnIndex(reference) : row.length;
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
      row[index] = value;
    }
    // Dense the sparse row (holes → "").
    const width = row.reduce((max, cell, index) => (cell !== undefined ? Math.max(max, index + 1) : max), 0);
    rows.push(Array.from({ length: width }, (_, index) => row[index] ?? ""));
  }
  return rows;
}

function parseSharedStrings(xml: string): string[] {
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
  const bytes = new Uint8Array(await file.arrayBuffer());
  const entries = readCentralDirectory(bytes);
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));

  const workbookEntry = byPath.get("xl/workbook.xml");
  if (workbookEntry === undefined) throw new Error("xlsx: xl/workbook.xml not found");
  const workbookXml = decoder.decode(await readEntry(bytes, workbookEntry));

  const relsEntry = byPath.get("xl/_rels/workbook.xml.rels");
  const relsXml = relsEntry !== undefined ? decoder.decode(await readEntry(bytes, relsEntry)) : "";
  const order = sheetOrder(workbookXml, relsXml);

  const sharedEntry = byPath.get("xl/sharedStrings.xml");
  const shared = sharedEntry !== undefined ? parseSharedStrings(decoder.decode(await readEntry(bytes, sharedEntry))) : [];

  const sheets: { name: string; rows: string[][] }[] = [];
  for (const { name, target } of order) {
    const entry = byPath.get(target);
    if (entry === undefined) continue;
    const xml = decoder.decode(await readEntry(bytes, entry));
    sheets.push({ name, rows: parseSheetXml(xml, shared) });
  }
  if (sheets.length === 0) throw new Error("xlsx: no worksheets found");
  return { sheets };
}
