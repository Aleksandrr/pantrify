/** CSV export (iteration #25): RFC 4180 cells, CRLF rows, UTF-8 BOM so Excel
 *  picks the encoding. Mirrors downloadXlsx (lib/xlsx.ts) — zero dependencies.
 *  Accepts XlsxCell rows so a sheet built for the XLSX export feeds CSV too. */

type CsvCell = string | number | boolean | Date | null | undefined;

const BOM = "\uFEFF";

/** Escape one CSV cell: quote it when it contains a separator, a quote or a
 *  line break; inner quotes double up (RFC 4180 §2.7). */
export function csvCell(value: CsvCell, separator = ","): string {
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "string"
        ? value
        : value instanceof Date
          ? value.toISOString()
          : String(value);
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
