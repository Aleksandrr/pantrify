/** CSV export (iteration #25): RFC 4180 cells, CRLF rows, UTF-8 BOM so Excel
 *  picks the encoding. Mirrors downloadXlsx (lib/xlsx.ts) — zero dependencies.
 *  Accepts XlsxCell rows so a sheet built for the XLSX export feeds CSV too.
 *  Iteration #30 (security): string cells starting a spreadsheet formula
 *  (= + - @, tab/CR) are neutralized with a leading apostrophe — RFC 4180
 *  quoting does NOT stop formula execution (PAT CSV Injection / OWASP). */

type CsvCell = string | number | boolean | Date | null | undefined;

const BOM = "\uFEFF";

/** Leading chars that make Excel/LibreOffice/Sheets execute a cell when the
 *  exported CSV is opened. Only string cells can start a formula; numbers,
 *  dates and booleans are emitted as literals and never guarded. */
const FORMULA_PREFIXES = new Set(["=", "+", "-", "@", "\t", "\r"]);

/** Escape one CSV cell: quote it when it contains a separator, a quote or a
 *  line break; inner quotes double up (RFC 4180 §2.7). Formula-looking string
 *  cells get a leading apostrophe so spreadsheet apps treat them as text. */
export function csvCell(value: CsvCell, separator = ","): string {
  const raw =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : value instanceof Date
          ? value.toISOString()
          : String(value);
  const text =
    typeof value === "string" && raw.length > 0 && FORMULA_PREFIXES.has(raw.charAt(0))
      ? `'${raw}`
      : raw;
  if (text.includes(separator) || text.includes('"') || text.includes("\n") || text.includes("\r")) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

/** Build the file body: one CRLF-terminated line per row, BOM-prefixed. */
export function buildCsv(rows: readonly CsvCell[][], separator = ","): string {
  const body = rows
    .map((row) => row.map((cell) => csvCell(cell, separator)).join(separator))
    .join("\r\n");
  return `${BOM}${body}${rows.length > 0 ? "\r\n" : ""}`;
}

/** Trigger a browser download for the generated .csv file. */
export function downloadCsv(rows: readonly CsvCell[][], fileName: string, separator = ","): void {
  const blob = new Blob([buildCsv(rows, separator)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName.endsWith(".csv") ? fileName : `${fileName}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
