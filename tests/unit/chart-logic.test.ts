import { describe, expect, it } from "vitest";
import { niceStep, priceAxis, priceStats, stepDecimals, xTickIndices } from "@/lib/chart-logic";

/** Pure math of the price-history chart (iteration #37). */

describe("priceStats", () => {
  it("computes min, max and the arithmetic mean", () => {
    const stats = priceStats([
      { date: "2026-10-01", price: 89.9 },
      { date: "2026-10-05", price: 85.5 },
      { date: "2026-10-09", price: 90 },
    ]);
    expect(stats.min).toBe(85.5);
    expect(stats.max).toBe(90);
    expect(stats.avg).toBeCloseTo(88.4667, 3);
  });

  it("returns zeros for an empty series (no NaN poisoning)", () => {
    expect(priceStats([])).toEqual({ min: 0, max: 0, avg: 0 });
  });
});

describe("niceStep", () => {
  it("snaps to 1 / 2 / 2.5 / 5 × 10^k", () => {
    expect(niceStep(0.8)).toBe(1);
    expect(niceStep(1.49)).toBe(2);
    expect(niceStep(2.4)).toBe(2.5);
    expect(niceStep(3)).toBe(5);
    expect(niceStep(7)).toBe(10);
    expect(niceStep(0.026)).toBeCloseTo(0.05, 10);
    expect(niceStep(40)).toBe(50);
  });

  it("never returns zero or NaN", () => {
    expect(niceStep(0)).toBe(1);
    expect(niceStep(Number.NaN)).toBe(1);
    expect(niceStep(Number.POSITIVE_INFINITY)).toBe(1);
  });
});

describe("priceAxis", () => {
  it("pads the domain to nice bounds covering the data", () => {
    const axis = priceAxis(89.9, 95.1);
    expect(axis.lo).toBeLessThanOrEqual(89.9);
    expect(axis.hi).toBeGreaterThanOrEqual(95.1);
    for (const tick of axis.ticks) {
      expect(tick).toBeGreaterThanOrEqual(axis.lo);
      expect(tick).toBeLessThanOrEqual(axis.hi);
    }
    // Ticks are evenly spaced by the step, lo → hi inclusive.
    expect(axis.ticks.at(0)).toBe(axis.lo);
    expect(axis.ticks.at(-1)).toBe(axis.hi);
    expect(axis.ticks.length).toBeGreaterThanOrEqual(3);
    expect(axis.ticks.length).toBeLessThanOrEqual(6);
    for (let index = 1; index < axis.ticks.length; index++) {
      expect((axis.ticks[index] ?? 0) - (axis.ticks[index - 1] ?? 0)).toBeCloseTo(axis.step, 10);
    }
  });

  it("gives a flat series breathing room around the line", () => {
    const axis = priceAxis(42, 42);
    expect(axis.lo).toBeLessThan(42);
    expect(axis.hi).toBeGreaterThan(42);
    expect(axis.lo).toBeGreaterThanOrEqual(0);
  });

  it("keeps the tick count sane for wild spans", () => {
    const axis = priceAxis(0.3, 100);
    expect(axis.ticks.length).toBeLessThanOrEqual(6);
    expect(axis.lo).toBeLessThanOrEqual(0.3);
    expect(axis.hi).toBeGreaterThanOrEqual(100);
  });
});

describe("stepDecimals", () => {
  it("derives the label decimals from the step", () => {
    expect(stepDecimals(5)).toBe(0);
    expect(stepDecimals(0.5)).toBe(1);
    expect(stepDecimals(0.05)).toBe(2);
    expect(stepDecimals(0.01)).toBe(2);
  });
});

describe("xTickIndices", () => {
  it("returns every index for short series", () => {
    expect(xTickIndices(3, 6)).toEqual([0, 1, 2]);
    expect(xTickIndices(0, 6)).toEqual([]);
  });

  it("spreads up to maxTicks positions including first and last, deduplicated", () => {
    expect(xTickIndices(10, 4)).toEqual([0, 3, 6, 9]);
    expect(xTickIndices(100, 6)).toEqual([0, 20, 40, 59, 79, 99]);
    expect(xTickIndices(6, 5)).toEqual([0, 1, 3, 4, 5]);
  });
});
