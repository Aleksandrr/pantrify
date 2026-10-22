import type { StockProduct } from "@/lib/grocy/schemas/stock";

/** Shared bits of the stock operation dialogs (plans/026 decomposition). */

interface DialogProps {
  product: StockProduct;
  onClose: () => void;
}

function addDays(date: Date, days: number): string {
  const result = new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  return result.toISOString().slice(0, 10);
}

function isoOrNull(value: string | undefined): string | undefined {
  return value && value.length > 0 ? value : undefined;
}

function optionalNumber(value: string | undefined): number | undefined {
  if (value === undefined || value.length === 0) return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export type { DialogProps };
export { addDays, isoOrNull, optionalNumber };
