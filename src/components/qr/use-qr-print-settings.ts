"use client";

import { useCallback, useState } from "react";

/**
 * Print settings of the batch QR dialog (iteration #51): the sheet layout is
 * user-tunable — code size on paper, labels per row, copies of each label,
 * error correction, captions and cut guides. Preferences are local to the
 * device (like the list prefs) and validated per-field on read, so a corrupt
 * or half-written value falls back to the default instead of breaking the
 * dialog.
 *
 * Defaults reproduce the pre-settings look byte-for-byte: 45 mm code, three
 * columns, one copy, ECC M, captions on, no cut lines.
 */

export type QrEcc = "L" | "M" | "Q" | "H";

export interface QrPrintSettings {
  /** QR size on paper, mm (upper bound — shrinks to the grid cell). */
  size: 25 | 35 | 45 | 60;
  /** Labels per row on the sheet (and in the preview). */
  columns: 2 | 3 | 4 | 5;
  /** Copies of every selected label. */
  copies: 1 | 2 | 3 | 5 | 10;
  /** Error correction level: denser pattern vs damage tolerance. */
  ecc: QrEcc;
  /** Title + subtitle captions under the code. */
  showNames: boolean;
  /** Dashed border as a scissors guide. */
  cutLines: boolean;
}

export const QR_SIZE_OPTIONS = [25, 35, 45, 60] as const satisfies readonly (25 | 35 | 45 | 60)[];
export const QR_COLUMN_OPTIONS = [2, 3, 4, 5] as const satisfies readonly (2 | 3 | 4 | 5)[];
export const QR_COPIES_OPTIONS = [1, 2, 3, 5, 10] as const satisfies readonly (1 | 2 | 3 | 5 | 10)[];
export const QR_ECC_OPTIONS = ["L", "M", "Q", "H"] as const satisfies readonly QrEcc[];

const STORAGE_KEY = "kladovaya-qr-print-settings";

const DEFAULTS: QrPrintSettings = {
  size: 45,
  columns: 3,
  copies: 1,
  ecc: "M",
  showNames: true,
  cutLines: false,
};

function readSettings(): QrPrintSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<QrPrintSettings>;
    return {
      size: QR_SIZE_OPTIONS.includes(parsed.size as (typeof QR_SIZE_OPTIONS)[number])
        ? (parsed.size as QrPrintSettings["size"])
        : DEFAULTS.size,
      columns: QR_COLUMN_OPTIONS.includes(parsed.columns as (typeof QR_COLUMN_OPTIONS)[number])
        ? (parsed.columns as QrPrintSettings["columns"])
        : DEFAULTS.columns,
      copies: QR_COPIES_OPTIONS.includes(parsed.copies as (typeof QR_COPIES_OPTIONS)[number])
        ? (parsed.copies as QrPrintSettings["copies"])
        : DEFAULTS.copies,
      ecc: QR_ECC_OPTIONS.includes(parsed.ecc as QrEcc) ? (parsed.ecc as QrEcc) : DEFAULTS.ecc,
      showNames: typeof parsed.showNames === "boolean" ? parsed.showNames : DEFAULTS.showNames,
      cutLines: typeof parsed.cutLines === "boolean" ? parsed.cutLines : DEFAULTS.cutLines,
    };
  } catch {
    return DEFAULTS;
  }
}

export function useQrPrintSettings(): QrPrintSettings & { update: (patch: Partial<QrPrintSettings>) => void } {
  const [settings, setSettings] = useState<QrPrintSettings>(readSettings);

  const update = useCallback((patch: Partial<QrPrintSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Private-mode storage or a full quota: the dialog still works,
        // the preference just does not survive the restart.
      }
      return next;
    });
  }, []);

  return { ...settings, update };
}
