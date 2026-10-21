/**
 * Minimal dependency-free XLSX writer (iteration #23: reports + selected-rows
 * export + product import).
 *
 * An .xlsx is a ZIP of XML parts (OOXML SpreadsheetML). This module builds
 * the five required parts with inline strings (no sharedStrings) and packs
 * them using the platform's CompressionStream("deflate-raw") — available in
 * every current browser and in Node ≥ 18, so no third-party zip library
 * (npm "xlsx" has open advisories; RULES.md 4.2 favors zero new deps).
 *
 * Verified against Excel / LibreOffice / Google Sheets opening rules:
 * [Content_Types].xml + _rels/.rels + xl/workbook.xml +
 * xl/_rels/workbook.xml.rels + xl/worksheets/sheetN.xml.
 */

export type XlsxCell = string | number | Date | null | undefined;

export interface XlsxSheet {
  name: string;
  /** Rectangular data: first row is the header. */
  rows: XlsxCell[][];
}

/* ---- CRC-32 (IEEE 802.3, store/stream both need it) --------------------- */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    const entry = CRC_TABLE[(crc ^ byte) & 0xff];
    if (entry === undefined) continue;
    crc = entry ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/* ---- XML parts ----------------------------------------------------------- */

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // strip the C1 control range + \r\n\t normalization Excel dislikes
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

/** Column letters: 0 → A, 25 → Z, 26 → AA … */
function columnLetter(index: number): string {
  let n = index;
  let out = "";
  do {
    out = String.fromCharCode(65 + (n % 26)) + out;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return out;
}

function cellXml(value: XlsxCell): string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number" && Number.isFinite(value)) {
    // Excel stores doubles; raw value is fine for reports.
    return `<v>${value}</v>`;
  }
  const text = value instanceof Date ? value.toISOString() : String(value);
  return `<is><t xml:space="preserve">${xmlEscape(text)}</t></is>`;
}

function sheetXml(rows: XlsxCell[][]): string {
  const body = rows
    .map((row, rowIndex) => {
      const cells = row
        .map((value, columnIndex) => {
          const content = cellXml(value);
          if (content === "") return "";
          const isNumber = typeof value === "number" && Number.isFinite(value);
          return `<c r="${columnLetter(columnIndex)}${rowIndex + 1}"${isNumber ? "" : ' t="inlineStr"'}>${content}</c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

interface ZipEntry {
  path: string;
  data: Uint8Array;
}

const encoder = new TextEncoder();

async function deflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

/** Little-endian writers. */
function u16(value: number): Uint8Array {
  const out = new Uint8Array(2);
  out[0] = value & 0xff;
  out[1] = (value >>> 8) & 0xff;
  return out;
}
function u32(value: number): Uint8Array {
  const out = new Uint8Array(4);
  out[0] = value & 0xff;
  out[1] = (value >>> 8) & 0xff;
  out[2] = (value >>> 16) & 0xff;
  out[3] = (value >>> 24) & 0xff;
  return out;
}
function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

/** Build the ZIP archive (deflate-raw, standard local headers + directory). */
async function buildZip(entries: ZipEntry[]): Promise<Blob> {
  const locals: Uint8Array[] = [];
  const directories: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path);
    const crc = crc32(entry.data);
    const compressed = await deflateRaw(entry.data);
    const useDeflate = compressed.length < entry.data.length;
    const payload = useDeflate ? compressed : entry.data;
    const method = useDeflate ? 8 : 0;

    locals.push(
      concat([
        u32(0x04034b50),
        u16(20),
        u16(0x0800), // UTF-8 names
        u16(method),
        u16(0), // mod time
        u16(0x21), // mod date: 1980-01-01 (fixed, deterministic output)
        u32(crc),
        u32(payload.length),
        u32(entry.data.length),
        u16(nameBytes.length),
        u16(0), // extra length
        nameBytes,
        payload,
      ]),
    );
    directories.push(
      concat([
        u32(0x02014b50),
        u16(20), // version made by
        u16(20), // version needed
        u16(0x0800),
        u16(method),
        u16(0), // mod time
        u16(0x21), // mod date
        u32(crc),
        u32(payload.length),
        u32(entry.data.length),
        u16(nameBytes.length),
        u16(0), // extra length
        u16(0), // comment length
        u16(0), // disk number
        u16(0), // internal attrs
        u32(0), // external attrs
        u32(offset),
        nameBytes,
      ]),
    );
    offset += 30 + nameBytes.length + payload.length;
  }
  const directory = concat(directories);
  // End of central directory: entry counts, directory size/offset, no comment.
  const eocd = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(directory.length),
    u32(offset),
    u16(0),
  ]);
  return new Blob([concat(locals) as BlobPart, directory as BlobPart, eocd as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

/** Exposed for tests: the sheet cell references (A1 …) built for a row. */
export function cellReference(rowIndex: number, columnIndex: number): string {
  return `${columnLetter(columnIndex)}${rowIndex + 1}`;
}

export function sheetName(index: number): string {
  return `sheet${index + 1}`;
}

/** Build an .xlsx Blob from one or more sheets (names ≤31 chars, unique). */
export async function buildXlsx(sheets: XlsxSheet[]): Promise<Blob> {
  if (sheets.length === 0) throw new Error("xlsx: at least one sheet required");
  const used = new Set<string>();
  const named = sheets.map((sheet, index) => {
    let name = sheet.name.slice(0, 31).replace(/[\\\/\?\*\[\]:]/g, " ").trim();
    if (name.length === 0) name = `Sheet${index + 1}`;
    while (used.has(name)) name = `${name.slice(0, 28)} ${index + 1}`;
    used.add(name);
    return { ...sheet, name };
  });

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
${named
  .map(
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  )
  .join("\n")}
</Types>`;

  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${named
    .map((sheet, index) => `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`)
    .join("")}</sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${named
  .map(
    (_, index) =>
      `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
  )
  .join("\n")}
</Relationships>`;

  const entries: ZipEntry[] = [
    { path: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    { path: "_rels/.rels", data: encoder.encode(rootRels) },
    { path: "xl/workbook.xml", data: encoder.encode(workbook) },
    { path: "xl/_rels/workbook.xml.rels", data: encoder.encode(workbookRels) },
    ...named.map((sheet, index) => ({
      path: `xl/worksheets/sheet${index + 1}.xml`,
      data: encoder.encode(sheetXml(sheet.rows)),
    })),
  ];
  return buildZip(entries);
}

/** Trigger a browser download for a generated workbook. */
export function downloadXlsx(sheets: XlsxSheet[], fileName: string): Promise<void> {
  return buildXlsx(sheets).then((blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName.endsWith(".xlsx") ? fileName : `${fileName}.xlsx`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  });
}

/** Normalize a value into an XlsxCell (reports build rows from live data). */
export function xlsxText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return String(value);
}
