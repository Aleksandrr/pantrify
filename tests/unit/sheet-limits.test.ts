import zlib from "node:zlib";
import { describe, expect, it } from "vitest";
import { buildXlsx } from "@/lib/xlsx";
import { readXlsx } from "@/lib/xlsx-reader";
import { readCsv } from "@/lib/csv-reader";
import { SheetReadError, SHEET_MAX_ENTRY_BYTES } from "@/lib/sheet-limits";

/** Reader hardening (iteration #67, PayloadsAllTheThings): hostile archives
 *  and CSVs fail FAST with a typed SheetReadError instead of pinning the
 *  tab — zip bombs (declared and lying-header), billion-laughs DTDs, runaway
 *  row/column/cell counts and oversized files. */

async function fileFrom(rows: (string | number)[][]): Promise<File> {
  const blob = await buildXlsx([{ name: "sheet1", rows }]);
  return new File([blob], "hostile.xlsx", { type: blob.type });
}

/* ---- hand-built ZIP (arbitrary headers) ------------------------------- */

function u16(value: number): Uint8Array {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff]);
}
function u32(value: number): Uint8Array {
  return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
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

interface CraftedEntry {
  path: string;
  data: Uint8Array;
  /** ZIP method: 0 stored, 8 deflate (data must already be compressed). */
  method?: 0 | 8;
  /** Lie to the central directory about the uncompressed size. */
  declaredUncompressed?: number;
}

/** A minimal ZIP whose central directory can say anything we want. */
function craftZip(entries: CraftedEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const locals: Uint8Array[] = [];
  const directories: Uint8Array[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = encoder.encode(entry.path);
    const method = entry.method ?? 0;
    const declared = entry.declaredUncompressed ?? entry.data.length;
    locals.push(
      concat([u32(0x04034b50), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0), u32(entry.data.length), u32(declared), u16(name.length), u16(0), name, entry.data]),
    );
    directories.push(
      concat([u32(0x02014b50), u16(20), u16(20), u16(0), u16(method), u16(0), u16(0), u32(0), u32(entry.data.length), u32(declared), u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), name]),
    );
    offset += 30 + name.length + entry.data.length;
  }
  return concat([
    ...locals,
    ...directories,
    concat([u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(directories.reduce((sum, d) => sum + d.length, 0)), u32(offset), u16(0)]),
  ]);
}

const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`;
const RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`;
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

function sheetXml(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

function craftedFile(entries: CraftedEntry[]): File {
  // The `as BlobPart` mirrors lib/xlsx.ts — Uint8Array<ArrayBufferLike> vs
  // the DOM lib's ArrayBuffer-typed BlobPart (TS 5.7 generic Uint8Arrays).
  return new File([craftZip(entries) as BlobPart], "crafted.xlsx", { type: "application/octet-stream" });
}

const baseEntries = (sheet: string): CraftedEntry[] => [
  { path: "[Content_Types].xml", data: new TextEncoder().encode(CONTENT_TYPES) },
  { path: "_rels/.rels", data: new TextEncoder().encode(ROOT_RELS) },
  { path: "xl/workbook.xml", data: new TextEncoder().encode(WORKBOOK) },
  { path: "xl/_rels/workbook.xml.rels", data: new TextEncoder().encode(RELS) },
  { path: "xl/worksheets/sheet1.xml", data: new TextEncoder().encode(sheet) },
];

function csvFile(text: string): File {
  return new File([new TextEncoder().encode(text)], "h.csv", { type: "text/csv" });
}

describe("readXlsx: hostile archives", () => {
  it("round-trips a workbook built by our own writer (regression)", async () => {
    const file = await fileFrom([["A", "B"], ["1", "x"], ["2", "y"]]);
    const { sheets } = await readXlsx(file);
    expect(sheets[0]?.rows).toEqual([["A", "B"], ["1", "x"], ["2", "y"]]);
  });

  it("refuses an oversized file outright (10 MB cap)", async () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.xlsx");
    await expect(readXlsx(big)).rejects.toMatchObject({ kind: "size" });
  });

  it("refuses an entry that DECLARES a bomb-size uncompressed length", async () => {
    const entries = baseEntries(sheetXml('<row r="1"><c r="A1" t="inlineStr"><is><t>x</t></is></c></row>'));
    entries[4] = { ...entries[4]!, declaredUncompressed: SHEET_MAX_ENTRY_BYTES + 1 };
    await expect(readXlsx(craftedFile(entries))).rejects.toMatchObject({ kind: "bomb" });
  });

  it("refuses a LYING zip bomb: small declared size, huge deflate stream", async () => {
    // 70 MB of zeros deflate to ~70 KB — the central directory claims 100 bytes.
    const bomb = zlib.deflateRawSync(Buffer.alloc(70 * 1024 * 1024));
    const entries = baseEntries("placeholder");
    entries[4] = {
      path: "xl/worksheets/sheet1.xml",
      data: new Uint8Array(bomb),
      method: 8,
      declaredUncompressed: 100,
    };
    await expect(readXlsx(craftedFile(entries))).rejects.toMatchObject({ kind: "bomb" });
  });

  it("refuses billion-laughs DTDs in the worksheet XML", async () => {
    const lol = `<?xml version="1.0"?><!DOCTYPE worksheet [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>&lol2;</t></is></c></row></sheetData></worksheet>`;
    const entries = baseEntries(lol);
    await expect(readXlsx(craftedFile(entries))).rejects.toMatchObject({ kind: "xml" });
  });

  it("refuses a DTD hiding in sharedStrings", async () => {
    const entries = baseEntries(sheetXml('<row r="1"><c r="A1" t="s"><v>0</v></c></row>'));
    entries.push({
      path: "xl/sharedStrings.xml",
      data: new TextEncoder().encode(`<?xml version="1.0"?><!DOCTYPE sst [<!ENTITY xxe "file:///etc/passwd">]><sst/>`),
    });
    await expect(readXlsx(craftedFile(entries))).rejects.toMatchObject({ kind: "xml" });
  });

  it("refuses a cell longer than Excel's own limit", async () => {
    const file = await fileFrom([["A"], ["b".repeat(40_000)]]);
    await expect(readXlsx(file)).rejects.toMatchObject({ kind: "cell" });
  });

  it("refuses more than 10 000 rows", async () => {
    const rows: string[][] = [["A"]];
    for (let i = 0; i < 10_001; i += 1) rows.push([`${i}`]);
    const file = await fileFrom(rows);
    await expect(readXlsx(file)).rejects.toMatchObject({ kind: "rows" });
  });

  it("refuses the ZZZZ1 sparse-column bomb (and any column ≥ 256)", async () => {
    const entries = baseEntries(sheetXml('<row r="1"><c r="ZZZZ1" t="inlineStr"><is><t>x</t></is></c></row>'));
    await expect(readXlsx(craftedFile(entries))).rejects.toMatchObject({ kind: "columns" });
    const wide = await fileFrom([Array.from({ length: 300 }, (_, i) => `${i}`)]);
    await expect(readXlsx(wide)).rejects.toMatchObject({ kind: "columns" });
  });

  it("ignores formula cells without cached values (no <f> execution)", async () => {
    const entries = baseEntries(
      sheetXml('<row r="1"><c r="A1"><f>WEBSERVICE("http://evil.example/")</f></c><c r="B1" t="inlineStr"><is><t>=2+2</t></is></c></row>'),
    );
    const { sheets } = await readXlsx(craftedFile(entries));
    // Formula without <v> → empty; formula-looking text stays inert text.
    expect(sheets[0]?.rows[0]?.[0]).toBe("");
    expect(sheets[0]?.rows[0]?.[1]).toBe("=2+2");
  });
});

describe("readCsv: hostile files", () => {
  it("refuses an oversized file", async () => {
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.csv");
    await expect(readCsv(big)).rejects.toMatchObject({ kind: "size" });
  });

  it("refuses a cell longer than Excel's limit", async () => {
    await expect(readCsv(csvFile(`a\n${"b".repeat(40_000)}`))).rejects.toMatchObject({ kind: "cell" });
  });

  it("refuses more than 10 000 rows", async () => {
    const text = Array.from({ length: 10_002 }, (_, i) => `${i}`).join("\n");
    await expect(readCsv(csvFile(text))).rejects.toMatchObject({ kind: "rows" });
  });

  it("refuses more than 256 columns", async () => {
    const line = "a,".repeat(300);
    await expect(readCsv(csvFile(`${line}b\nx`))).rejects.toMatchObject({ kind: "columns" });
  });

  it("SheetReadError carries the kind for i18n mapping", () => {
    const error = new SheetReadError("bomb", "test");
    expect(error.kind).toBe("bomb");
    expect(error.name).toBe("SheetReadError");
  });
});
