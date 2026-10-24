import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useColumnFilters, type ListColumn } from "@/components/list/list-views";

interface Row {
  name: string;
  category: string;
  due: string | null;
}

const columns: ListColumn<Row>[] = [
  { header: "Название", cell: (row) => row.name, filterText: (row) => row.name },
  { header: "Категория", cell: (row) => row.category, filterText: (row) => row.category },
  { header: "Срок", cell: () => null, filterDate: (row) => row.due },
  { header: "", cell: () => null },
];

const items: Row[] = [
  { name: "Молоко", category: "Молочное", due: "2026-11-20" },
  { name: "Кефир", category: "Молочное", due: "2027-04-15" },
  { name: "Хлеб", category: "Выпечка", due: null },
];

describe("useColumnFilters (Excel AutoFilter, iteration #35)", () => {
  it("returns everything untouched while no filter is applied", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    expect(result.current.filtered).toEqual(items);
    expect(result.current.activeCount).toBe(0);
  });

  it("exposes the unique sorted values per column for the popup", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    expect(result.current.filters.options["Категория"]).toEqual(["Выпечка", "Молочное"]);
    expect(result.current.filters.options["Название"]).toEqual(["Кефир", "Молоко", "Хлеб"]);
    expect(result.current.filters.options[""]).toBeUndefined();
    // Date columns do not join the value lists.
    expect(result.current.filters.options["Срок"]).toBeUndefined();
  });

  it("keeps only the rows whose value is selected", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", ["Молочное"]));
    expect(result.current.filtered).toEqual([
      { name: "Молоко", category: "Молочное", due: "2026-11-20" },
      { name: "Кефир", category: "Молочное", due: "2027-04-15" },
    ]);
    expect(result.current.activeCount).toBe(1);
  });

  it("ANDs two active column filters", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", ["Молочное"]));
    act(() => result.current.filters.onChange("Название", ["Кефир"]));
    expect(result.current.filtered).toEqual([{ name: "Кефир", category: "Молочное", due: "2027-04-15" }]);
  });

  it("an empty selection resets the column to «all»", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", ["Выпечка"]));
    expect(result.current.filtered.length).toBe(1);
    act(() => result.current.filters.onChange("Категория", []));
    expect(result.current.filtered).toEqual(items);
    expect(result.current.activeCount).toBe(0);
  });
});

describe("useColumnFilters — date ranges (iteration #36)", () => {
  it("keeps the rows inside [from, to] (exact day = from == to)", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Срок", { from: "2026-11-20", to: "2026-11-20" }));
    expect(result.current.filtered).toEqual([{ name: "Молоко", category: "Молочное", due: "2026-11-20" }]);
    expect(result.current.activeCount).toBe(1);
  });

  it("keeps the rows inside an open-ended range", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Срок", { from: "2027-01-01", to: null }));
    expect(result.current.filtered).toEqual([{ name: "Кефир", category: "Молочное", due: "2027-04-15" }]);
  });

  it("«blank» keeps only the rows without a date («Бессрочно»)", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Срок", { from: null, to: null, blank: true }));
    expect(result.current.filtered).toEqual([{ name: "Хлеб", category: "Выпечка", due: null }]);
  });

  it("an empty range (no from/to/blank) resets the column — also via null", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Срок", { from: null, to: "2026-12-31" }));
    expect(result.current.filtered.length).toBe(1);
    act(() => result.current.filters.onChange("Срок", { from: null, to: null }));
    expect(result.current.filtered).toEqual(items);
    act(() => result.current.filters.onChange("Срок", { from: "2026-01-01", to: null }));
    expect(result.current.filtered.length).toBe(2); // Молоко + Кефир (Хлеб без даты скрыт)
    act(() => result.current.filters.onChange("Срок", null));
    expect(result.current.filtered).toEqual(items);
    expect(result.current.activeCount).toBe(0);
  });

  it("ANDs a date range with a value selection", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Срок", { from: "2026-01-01", to: "2026-12-31" }));
    act(() => result.current.filters.onChange("Категория", ["Молочное"]));
    expect(result.current.filtered).toEqual([{ name: "Молоко", category: "Молочное", due: "2026-11-20" }]);
  });
});
