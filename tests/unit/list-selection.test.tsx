import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { pageSelectState, togglePage, useListSelection } from "@/components/list/list-selection";

interface Row {
  id: number;
  name: string;
}

const keyOf = (row: Row): number => row.id;
const rows: Row[] = [
  { id: 1, name: "Молоко" },
  { id: 2, name: "Хлеб" },
  { id: 3, name: "Сыр" },
];

describe("useListSelection (bulk selection kit)", () => {
  it("toggles rows and counts them", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "filters"));
    expect(result.current.count).toBe(0);
    act(() => result.current.toggle(rows[0]!));
    act(() => result.current.toggle(rows[2]!));
    expect(result.current.count).toBe(2);
    expect(result.current.isSelected(rows[0]!)).toBe(true);
    expect(result.current.isSelected(rows[1]!)).toBe(false);
    // Toggling the same row again removes it.
    act(() => result.current.toggle(rows[0]!));
    expect(result.current.count).toBe(1);
  });

  it("clears the whole selection", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "filters"));
    act(() => result.current.toggle(rows[0]!));
    act(() => result.current.toggle(rows[1]!));
    act(() => result.current.clear());
    expect(result.current.count).toBe(0);
  });

  it("resets when the driving filter (resetKey) changes", () => {
    const { result, rerender } = renderHook<
      ReturnType<typeof useListSelection<Row>>,
      { resetKey: string }
    >(({ resetKey }) => useListSelection<Row>(keyOf, resetKey), {
      initialProps: { resetKey: "search-a" },
    });
    act(() => result.current.toggle(rows[0]!));
    expect(result.current.count).toBe(1);
    rerender({ resetKey: "search-b" });
    expect(result.current.count).toBe(0);
  });

  it("keeps the selection while paging (same resetKey)", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "filters"));
    act(() => result.current.toggle(rows[0]!));
    // Same key re-render — selection survives page turns / mode switches.
    expect(result.current.count).toBe(1);
  });
});

describe("pageSelectState", () => {
  it("reports off / some / all for the current page", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "k"));

    expect(pageSelectState(rows, result.current)).toEqual({ checked: false, indeterminate: false });

    act(() => result.current.toggle(rows[0]!));
    expect(pageSelectState(rows, result.current)).toEqual({ checked: false, indeterminate: true });

    act(() => result.current.toggle(rows[1]!));
    act(() => result.current.toggle(rows[2]!));
    expect(pageSelectState(rows, result.current)).toEqual({ checked: true, indeterminate: false });
  });

  it("an empty page is never selected", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "k"));
    expect(pageSelectState([], result.current)).toEqual({ checked: false, indeterminate: false });
  });
});

describe("togglePage", () => {
  it("selects every page row, then clears them all", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "k"));
    act(() => togglePage(rows, result.current));
    expect(result.current.count).toBe(3);
    act(() => togglePage(rows, result.current));
    expect(result.current.count).toBe(0);
  });

  it("clears a partial selection too (indeterminate → off)", () => {
    const { result } = renderHook(() => useListSelection<Row>(keyOf, "k"));
    act(() => result.current.toggle(rows[1]!));
    act(() => togglePage(rows, result.current));
    expect(result.current.count).toBe(0);
  });
});
