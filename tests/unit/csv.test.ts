import { describe, expect, it } from "vitest";
import { buildCsv, csvCell } from "@/lib/csv";

/** CSV export (iteration #25): RFC 4180 escaping, CRLF rows, UTF-8 BOM. */

describe("csvCell", () => {
  it("keeps plain values unquoted", () => {
    expect(csvCell("Cookies")).toBe("Cookies");
    expect(csvCell(12)).toBe("12");
    expect(csvCell(-1.5)).toBe("-1.5");
    expect(csvCell(true)).toBe("true");
  });

  it("renders empty cells for null and undefined", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });

  it("quotes cells with a separator, doubling inner quotes (RFC 4180 §2.7)", () => {
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('Скажи "да"')).toBe('"Скажи ""да"""');
    expect(csvCell("multi\nline")).toBe('"multi\nline"');
    expect(csvCell("carriage\rreturn")).toBe('"carriage\rreturn"');
  });

  it("respects a custom separator — the semicolon cell stays unquoted", () => {
    expect(csvCell("a,b", ";")).toBe("a,b");
    expect(csvCell("a;b", ";")).toBe('"a;b"');
  });

  it("serializes dates as ISO strings", () => {
    expect(csvCell(new Date("2026-10-21T12:00:00.000Z"))).toBe("2026-10-21T12:00:00.000Z");
  });

  it("neutralizes spreadsheet-formula string cells with a leading apostrophe (PAT CSV Injection)", () => {
    expect(csvCell("=2+5+cmd|' /C calc'!A0")).toBe("'=2+5+cmd|' /C calc'!A0");
    expect(csvCell("@SUM(1+1)*cmd|' /C calc'!A0")).toBe("'@SUM(1+1)*cmd|' /C calc'!A0");
    expect(csvCell("+HYPERLINK(\"http://evil\")")).toBe(`"'+HYPERLINK(""http://evil"")"`);
    expect(csvCell("-rundll32|'URL.dll,OpenURL calc.exe'!A")).toBe(`"'-rundll32|'URL.dll,OpenURL calc.exe'!A"`);
    expect(csvCell("\t=IMPORTXML(\"http://evil\",\"//a\")")).toBe(`"'\t=IMPORTXML(""http://evil"",""//a"")"`);
    expect(csvCell("=cmd")).toBe("'=cmd");
  });

  it("leaves numeric negatives, dates and plain text untouched — only strings are guarded", () => {
    expect(csvCell(-1.5)).toBe("-1.5");
    expect(csvCell(-42)).toBe("-42");
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(true)).toBe("true");
  });

  it("guards before quoting: a formula cell that needs quoting keeps the apostrophe inside quotes", () => {
    expect(csvCell("=1,cmd|' /C calc'!A0")).toBe(`"'=1,cmd|' /C calc'!A0"`);
  });
});

describe("buildCsv", () => {
  it("joins rows with CRLF, terminates the last row and prefixes the BOM", () => {
    const body = buildCsv([
      ["Товар", "Кол-во"],
      ["Молоко", 2],
    ]);
    expect(body).toBe("\uFEFFТовар,Кол-во\r\nМолоко,2\r\n");
  });

  it("escapes row values end-to-end", () => {
    expect(buildCsv([["Сырники, 4 шт", 'порция "стандарт"']])).toBe(
      '\uFEFF"Сырники, 4 шт","порция ""стандарт"""\r\n',
    );
  });

  it("returns a bare BOM for zero rows", () => {
    expect(buildCsv([])).toBe("\uFEFF");
  });
});
