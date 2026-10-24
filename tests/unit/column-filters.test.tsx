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
  });

  it("keeps only the rows whose value is selected", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", ["Молочное"]));
    expect(result.current.filtered).toEqual([
      { name: "Молоко", category: "Молочное" },
      { name: "Кефир", category: "Молочное" },
    ]);
    expect(result.current.activeCount).toBe(1);
  });

  it("ANDs two active column filters", () => {
    const { result } = renderHook(() => useColumnFilters(items, columns));
    act(() => result.current.filters.onChange("Категория", ["Молочное"]));
    act(() => result.current.filters.onChange("Название", ["Кефир"]));
    expect(result.current.filtered).toEqual([{ name: "Кефир", category: "Молочное" }]);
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
