import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useColumnFilters, type ListColumn } from "@/components/list/list-views";

interface Row {
  name: string;
  category: string;
}

const columns: ListColumn<Row>[] = [
  { header: "Название", cell: (row) => row.name, filterText: (row) => row.name },
  { header: "Категория", cell: (row) => row.category, filterText: (row) => row.category },
  { header: "", cell: () => null },
];

const items: Row[] = [
  { name: "Молоко", category: "Молочное" },
  { name: "Кефир", category: "Молочное" },
  { name: "Хлеб", category: "Выпечка" },
];

describe("useColumnFilters", () => {
  it("returns everything untouched while no filter has text", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    expect(result.current.filtered).toEqual(items);
    expect(result.current.activeCount).toBe(0);
  });

  it("filters by one column, case-insensitively", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Название", "мол"));
    expect(result.current.filtered).toEqual([{ name: "Молоко", category: "Молочное" }]);
    expect(result.current.activeCount).toBe(1);
  });

  it("ANDs two active column filters", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Название", "о"));
    expect(result.current.filtered.length).toBe(1); // Молоко
    act(() => result.current.filters.onChange("Категория", "молоч"));
    expect(result.current.filtered).toEqual([{ name: "Молоко", category: "Молочное" }]);
  });

  it("ignores whitespace-only input", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Название", "   "));
    expect(result.current.filtered).toEqual(items);
    expect(result.current.activeCount).toBe(0);
  });

  it("clearing a filter restores the full list", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", "Выпечка"));
    expect(result.current.filtered.length).toBe(1);
    act(() => result.current.filters.onChange("Категория", ""));
    expect(result.current.filtered).toEqual(items);
  });
});
