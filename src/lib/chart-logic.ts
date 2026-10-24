/**
 * Pure math for the price-history line chart (iteration #37) — unit tested
 * in tests/unit/chart-logic.test.ts. No React, no DOM: the component only
 * projects these numbers into SVG.
 */

export interface PricePoint {
  /** ISO yyyy-mm-dd. */
  date: string;
  price: number;
  /** Store name for the tooltip (null = no store). */
  store?: string | null;
}

/** min / max / arithmetic mean over the points. */
export function priceStats(points: readonly PricePoint[]): { min: number; max: number; avg: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  let sum = 0;
  for (const point of points) {
    if (point.price < min) min = point.price;
    if (point.price > max) max = point.price;
    sum += point.price;
  }
  if (points.length === 0) return { min: 0, max: 0, avg: 0 };
  return { min, max, avg: sum / points.length };
}

/** Smallest «nice» step (1 / 2 / 2.5 / 5 × 10^k) not smaller than raw. */
export function niceStep(raw: number): number {
  if (!Number.isFinite(raw) || raw <= 0) return 1;
  const exponent = Math.floor(Math.log10(raw));
  const power = 10 ** exponent;
  const fraction = raw / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power;
}

/** Round to the decimals the step can represent (kills float drift). */
function roundTo(step: number, value: number): number {
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * The price axis: the [min, max] of the data padded to «nice» bounds —
 * a flat series gets breathing room around the line, the grid never slices
 * through the points. Ticks run lo → hi by the step (2–6 of them).
 */
export function priceAxis(min: number, max: number): { lo: number; hi: number; step: number; ticks: number[] } {
  const span = max - min;
  const padded = span === 0 ? { min: min - Math.max(Math.abs(min) * 0.05, 0.5), max: max + Math.max(Math.abs(max) * 0.05, 0.5) } : { min, max };
  let step = niceStep((padded.max - padded.min) / 3);
  // Keep the tick count sane (3–5 lines) even for wild spans.
  while ((padded.max - padded.min) / step > 5) step *= 2;
  const lo = roundTo(step, Math.floor(padded.min / step) * step);
  const hi = roundTo(step, Math.ceil(padded.max / step) * step);
  const ticks: number[] = [];
  for (let value = lo; value <= hi + step / 2; value += step) ticks.push(roundTo(step, value));
  return { lo, hi, step, ticks };
}

/** Decimal places a tick label needs given the step (0.05 → 2). */
export function stepDecimals(step: number): number {
  return Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
}

/**
 * X tick indices: up to maxTicks evenly spaced positions, ALWAYS including
 * the first and the last point, deduplicated (short series → every index).
 */
export function xTickIndices(count: number, maxTicks: number): number[] {
  if (count <= 0) return [];
  if (count <= maxTicks) return Array.from({ length: count }, (_, index) => index);
  const stride = (count - 1) / (maxTicks - 1);
  const indices: number[] = [];
  for (let index = 0; index < maxTicks; index++) {
    const rounded = Math.round(index * stride);
    if (indices.length === 0 || indices[indices.length - 1] !== rounded) indices.push(rounded);
  }
  return indices;
}
