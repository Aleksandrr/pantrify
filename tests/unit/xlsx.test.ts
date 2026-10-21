import { describe, expect, it } from "vitest";
import { inflateRawSync } from "node:zlib";
import { buildXlsx, cellReference, type XlsxSheet } from "@/lib/xlsx";
import { readXlsx } from "@/lib/xlsx-reader";

/**
 * The XLSX writer/reader round-trip (iteration #23). Node ≥ 18 ships
 * CompressionStream/DecompressionStream, so the same code paths as the
 * browser are exercised for real: zip structure, CRC-protected parts,
 * sheet XML, then a read-back through the import parser.
 */

const sheet: XlsxSheet = {
  name: "Склад 21.10",
  rows: [
    ["Товар", "Кол-во", "Цена"],
    ["Молоко «Домик в деревне»", 2, 89.9],
    ["Хлеб & булка <бородинская>", 1, 45],
    ["", 0, null],
  ],
};

function findCentralDirectory(bytes: Uint8Array): number {
  for (let i = bytes.length - 22; i >= 0; i -= 1) {
    if (bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x05 && bytes[i + 3] === 0x06) return i;
  }
  return -1;
}

describe("xlsx writer", () => {
  it("produces a valid zip container with the five required parts", async () => {
    const blob = await buildXlsx([sheet]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Local file header signature.
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    const eocd = findCentralDirectory(bytes);
    expect(eocd).toBeGreaterThan(0);
    const names: string[] = [];
    const count = bytes[eocd + 10]! | (bytes[eocd + 11]! << 8);
    let cursor = (bytes[eocd + 16]! | (bytes[eocd + 17]! << 8) | (bytes[eocd + 18]! << 16) | (bytes[eocd + 19]! << 24)) >>> 0;
    for (let index = 0; index < count; index += 1) {
      const nameLength = bytes[cursor + 28]! | (bytes[cursor + 29]! << 8);
      names.push(new TextDecoder().decode(bytes.subarray(cursor + 46, cursor + 46 + nameLength)));
      cursor += 46 + nameLength + (bytes[cursor + 30]! | (bytes[cursor + 31]! << 8)) + (bytes[cursor + 32]! | (bytes[cursor + 33]! << 8));
    }
    expect(names).toEqual(
      expect.arrayContaining(["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml"]),
    );
  });

  it("deflates parts that a real zip tool can inflate back", async () => {
    const blob = await buildXlsx([sheet]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Locate xl/worksheets/sheet1.xml via its local header.
    const marker = new TextEncoder().encode("xl/worksheets/sheet1.xml");
    outer: for (let i = 0; i < bytes.length - marker.length; i += 1) {
      for (let j = 0; j < marker.length; j += 1) {
        if (bytes[i + j] !== marker[j]) continue outer;
      }
      // The local header precedes the name: method at +8, sizes at +18/+22.
      const header = i - 30;
      if (header < 0 || (bytes[header] !== 0x50 && bytes[header + 3] !== 0x04)) continue;
      const method = bytes[header + 8]!;
      const compressedSize = (bytes[header + 18]! | (bytes[header + 19]! << 8) | (bytes[header + 20]! << 16) | (bytes[header + 21]! << 24)) >>> 0;
      const dataStart = i + marker.length;
      const raw = bytes.subarray(dataStart, dataStart + compressedSize);
      const xml = method === 8 ? inflateRawSync(raw).toString("utf8") : new TextDecoder().decode(raw);
      expect(xml).toContain("&amp;");
      expect(xml).toContain("Молоко «Домик в деревне»");
      expect(xml).toContain("&lt;бородинская&gt;");
      expect(xml).toContain('<c r="B2"><v>2</v></c>');
      break;
    }
  });

  it("round-trips through the reader with values intact", async () => {
    const blob = await buildXlsx([sheet, { name: "Покупки", rows: [["Список"], ["Продукты"]] }]);
    const parsed = await readXlsx(blob);
    expect(parsed.sheets).toHaveLength(2);
    expect(parsed.sheets[0]?.name).toBe("Склад 21.10");
    expect(parsed.sheets[0]?.rows[1]).toEqual(["Молоко «Домик в деревне»", "2", "89.9"]);
    expect(parsed.sheets[0]?.rows[2]).toEqual(["Хлеб & булка <бородинская>", "1", "45"]);
    expect(parsed.sheets[1]?.rows).toEqual([["Список"], ["Продукты"]]);
  });

  it("builds the A1-style references", () => {
    expect(cellReference(0, 0)).toBe("A1");
    expect(cellReference(1, 1)).toBe("B2");
    expect(cellReference(0, 26)).toBe("AA1");
  });
});
