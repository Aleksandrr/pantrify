import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { compareBySortValue, useListSort } from "@/components/list/list-sorting";

/** Click-to-sort (iteration #37): the shared hook + comparator. */

interface Row {
  name: string;
  qty: number | null;
}

const items: Row[] = [
  { name: "Молоко", qty: 3 },
  { name: "Кефир 10", qty: null },
  { name: "Кефир 2", qty: 1 },
  { name: "Хлеб", qty: 10 },
];

const columns = [
  { header: "Название", sortValue: (row: Row) => row.name },
  { header: "Кол-во", sortValue: (row: Row) => row.qty },
  { header: "Без проекции" },
];

describe("compareBySortValue (iteration #37)", () => {
  it("compares numbers numerically", () => {
    expect(compareBySortValue(1, 10, "asc")).toBeLessThan(0);
    expect(compareBySortValue(10, 1, "asc")).toBeGreaterThan(0);
    expect(compareBySortValue(2, 2, "asc")).toBe(0);
  });

  it("compares strings through the numeric-aware collator (Кефир 2 before Кефир 10)", () => {
    expect(compareBySortValue("Кефир 2", "Кефир 10", "asc")).toBeLessThan(0);
    expect(compareBySortValue("Кефир 10", "Кефир 2", "asc")).toBeGreaterThan(0);
  });

  it("flips the sign for desc (non-blank values)", () => {
    expect(compareBySortValue(1, 10, "desc")).toBeGreaterThan(0);
    expect(compareBySortValue("А", "Б", "desc")).toBeGreaterThan(0);
  });

  it("sinks blanks to the END in both directions (Excel semantics)", () => {
    expect(compareBySortValue(null, 5, "asc")).toBeGreaterThan(0);
    expect(compareBySortValue(5, null, "asc")).toBeLessThan(0);
    expect(compareBySortValue(null, 5, "desc")).toBeGreaterThan(0);
    expect(compareBySortValue(5, null, "desc")).toBeLessThan(0);
    expect(compareBySortValue(undefined, null, "asc")).toBe(0);
  });
});

describe("useListSort (iteration #37)", () => {
  it("returns the input order while no sort is applied", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    expect(result.current.sorted).toEqual(items);
    expect(result.current.sort).toBeNull();
    expect(result.current.sortKey).toBe("");
  });

  it("cycles asc → desc → reset on the same header", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sort).toEqual({ header: "Кол-во", dir: "asc" });
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sort).toEqual({ header: "Кол-во", dir: "desc" });
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sort).toBeNull();
    expect(result.current.sorted).toEqual(items);
  });

  it("sorts numbers ascending and descending, blanks last both ways", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sorted.map((row) => row.name)).toEqual(["Кефир 2", "Молоко", "Хлеб", "Кефир 10"]);
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sorted.map((row) => row.name)).toEqual(["Хлеб", "Молоко", "Кефир 2", "Кефир 10"]);
  });

  it("sorts strings with the numeric-aware collator", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Название"));
    expect(result.current.sorted.map((row) => row.name)).toEqual(["Кефир 2", "Кефир 10", "Молоко", "Хлеб"]);
  });

  it("switching to another column restarts from asc", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Кол-во"));
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sort).toEqual({ header: "Кол-во", dir: "desc" });
    act(() => result.current.toggle("Название"));
    expect(result.current.sort).toEqual({ header: "Название", dir: "asc" });
  });

  it("ignores a header without a sortValue projection", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Без проекции"));
    expect(result.current.sort).toEqual({ header: "Без проекции", dir: "asc" });
    // No projection → the hook keeps the input order untouched.
    expect(result.current.sorted).toEqual(items);
    expect(result.current.sortKey).toBe("Без проекции:asc");
  });

  it("sortKey mirrors the state for pagination reset keys", () => {
    const { result } = renderHook(() => useListSort(items, columns));
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sortKey).toBe("Кол-во:asc");
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sortKey).toBe("Кол-во:desc");
    act(() => result.current.toggle("Кол-во"));
    expect(result.current.sortKey).toBe("");
  });
});
