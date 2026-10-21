import { describe, expect, it } from "vitest";
import { readCsv } from "@/lib/csv-reader";

/** CSV reader (iteration #24): shares the XLSX result shape so the product
 *  import pipeline handles both. Real-world cases: Russian Excel (";"
 *  delimiter, Windows-1251), RFC 4180 quoting, BOM, CRLF, single column. */

function csvFile(text: string): File {
  return new File([new TextEncoder().encode(text)], "products.csv", { type: "text/csv" });
}

describe("readCsv", () => {
  it("parses comma-separated rows with a header", async () => {
    const { sheets } = await readCsv(csvFile("Name,Unit,Price\nМолоко,л,89.9\nКефир,л,99"));
    expect(sheets[0]?.rows).toEqual([
      ["Name", "Unit", "Price"],
      ["Молоко", "л", "89.9"],
      ["Кефир", "л", "99"],
    ]);
  });

  it("detects the semicolon delimiter of Russian Excel", async () => {
    const { sheets } = await readCsv(csvFile("Название;Единица\nМолоко;л\nКефир;л"));
    expect(sheets[0]?.rows).toEqual([
      ["Название", "Единица"],
      ["Молоко", "л"],
      ["Кефир", "л"],
    ]);
  });

  it("keeps quoted fields with embedded delimiters, doubled quotes and newlines", async () => {
    const { sheets } = await readCsv(csvFile('"Молоко;2,5%";1\n"Хлеб ""Бородинский"", нарезка";2\n"много\nстрок";3'));
    expect(sheets[0]?.rows).toEqual([
      ["Молоко;2,5%", "1"],
      ['Хлеб "Бородинский", нарезка', "2"],
      ["много\nстрок", "3"],
    ]);
  });

  it("strips the UTF-8 BOM and handles CRLF line endings", async () => {
    const { sheets } = await readCsv(csvFile("Название;Мин. запас\r\nМолоко;2\r\n"));
    expect(sheets[0]?.rows).toEqual([
      ["Название", "Мин. запас"],
      ["Молоко", "2"],
    ]);
  });

  it("falls back to Windows-1251 when the bytes are not valid UTF-8", async () => {
    // "Молоко;2\n" in Windows-1251: М=CC о=EE л=EB о=EE к=EA о=EE.
    const bytes = new Uint8Array([0xcc, 0xee, 0xeb, 0xee, 0xea, 0xee, 0x3b, 0x32, 0x0a]);
    const { sheets } = await readCsv(new File([bytes], "products.csv"));
    expect(sheets[0]?.rows).toEqual([["Молоко", "2"]]);
  });

  it("returns no rows for an empty file", async () => {
    const { sheets } = await readCsv(csvFile(""));
    expect(sheets[0]?.rows).toEqual([]);
  });

  it("returns a single sheet with no rows for whitespace-only input", async () => {
    const { sheets } = await readCsv(csvFile("  \n \n"));
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.rows).toEqual([]);
  });

  it("reads a single column without any delimiter", async () => {
    const { sheets } = await readCsv(csvFile("Молоко\nКефир\n"));
    expect(sheets[0]?.rows).toEqual([["Молоко"], ["Кефир"]]);
  });
});
