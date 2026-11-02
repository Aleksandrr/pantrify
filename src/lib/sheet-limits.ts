/**
 * Shared defensive limits for user-supplied spreadsheets (iteration #67,
 * PayloadsAllTheThings hardening) + the typed error the readers throw.
 *
 * The XLSX/CSV readers parse untrusted files fully client-side; without caps
 * a hostile archive (zip bomb, billion-laughs XML, a 4 GB "cell") can pin a
 * tab at 100% CPU/memory. The limits mirror what real files contain — Excel
 * itself caps a cell at 32,767 characters, and a household inventory sheet
 * is thousands of rows at most — so honest files never hit them.
 */

/** A single sheet file is refused above this size (XLSX or CSV bytes). */
export const SHEET_MAX_FILE_BYTES = 10 * 1024 * 1024;

/** One inflated ZIP part is refused above this (declared or actual). */
export const SHEET_MAX_ENTRY_BYTES = 64 * 1024 * 1024;

/** Total inflated bytes across the parts we actually read. */
export const SHEET_MAX_TOTAL_BYTES = 128 * 1024 * 1024;

/** Worksheets parsed per workbook (the imports use the first one). */
export const SHEET_MAX_SHEETS = 8;

/** Data rows per sheet (header included). */
export const SHEET_MAX_ROWS = 10_000;

/** Columns per row — matches Excel's reasonable range, kills the sparse
 *  "ZZZZ1" reference attack (26⁴ ≈ 457k-slot arrays per row). */
export const SHEET_MAX_COLUMNS = 256;

/** Characters per cell — Excel's own hard limit is 32,767. */
export const SHEET_MAX_CELL_CHARS = 32_767;

export type SheetReadErrorKind =
  | "size"
  | "bomb"
  | "rows"
  | "columns"
  | "cell"
  | "xml";

/** A spreadsheet rejected by a defensive limit — `kind` maps to an i18n
 *  message in the import dialogs; the raw message stays for logs. */
export class SheetReadError extends Error {
  constructor(
    readonly kind: SheetReadErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "SheetReadError";
  }
}

/** Excel/OOXML files never carry a DTD — internal entity definitions are
 *  the billion-laughs vector, so any DOCTYPE/ENTITY is refused outright. */
export function assertPlainSpreadsheetXml(xml: string, part: string): void {
  if (/<!\s*(DOCTYPE|ENTITY)/i.test(xml)) {
    throw new SheetReadError("xml", `sheet: ${part} contains a DTD (not allowed)`);
  }
}
