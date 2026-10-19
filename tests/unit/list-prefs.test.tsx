import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useListPrefs, usePagedItems } from "@/components/list/list-prefs";

function withFreshStorage(): void {
  window.localStorage.clear();
}

describe("useListPrefs", () => {
  it("returns defaults when nothing is stored", () => {
    withFreshStorage();
    const { result } = renderHook(() => useListPrefs("chores"));
    expect(result.current.mode).toBe("cards");
    expect(result.current.pageSize).toBe(25);
  });

  it("honours per-list defaults (stock starts as a table)", () => {
    withFreshStorage();
    const { result } = renderHook(() => useListPrefs("stock", { mode: "table" }));
    expect(result.current.mode).toBe("table");
  });

  it("persists changes per list key", () => {
    withFreshStorage();
    const { result } = renderHook(() => useListPrefs("chores"));
    act(() => result.current.setMode("compact"));
    expect(result.current.mode).toBe("compact");
    act(() => result.current.setPageSize(50));
    expect(result.current.pageSize).toBe(50);

    // Other lists are untouched.
    const other = renderHook(() => useListPrefs("tasks")).result.current;
    expect(other.mode).toBe("cards");
    expect(other.pageSize).toBe(25);

    // Re-mounting reads the stored prefs back.
    const remount = renderHook(() => useListPrefs("chores")).result.current;
    expect(remount.mode).toBe("compact");
    expect(remount.pageSize).toBe(50);
  });
});

describe("usePagedItems", () => {
  const items = Array.from({ length: 42 }, (_, index) => index);

  it("slices the requested page", () => {
    const { result } = renderHook(() => usePagedItems(items, 25, "k"));
    expect(result.current.total).toBe(42);
    expect(result.current.page).toBe(1);
    expect(result.current.pageItems).toHaveLength(25);
    expect(result.current.from).toBe(1);
    expect(result.current.to).toBe(25);
    expect(result.current.pageCount).toBe(2);
  });

  it("navigates pages and clamps beyond the last page", () => {
    const { result } = renderHook(() => usePagedItems(items, 25, "k"));
    act(() => result.current.setPage(2));
    expect(result.current.pageItems[0]).toBe(25);
    expect(result.current.to).toBe(42);
    act(() => result.current.setPage(99));
    expect(result.current.page).toBe(2);
  });

  it("resets to the first page when the filters or page size change", () => {
    const { result, rerender } = renderHook<
      ReturnType<typeof usePagedItems<number>>,
      { key: string; size: 25 | 10 }
    >(({ key, size }) => usePagedItems(items, size, key), {
      initialProps: { key: "search-a", size: 25 },
    });
    act(() => result.current.setPage(2));
    rerender({ key: "search-b", size: 25 });
    expect(result.current.page).toBe(1);
    act(() => result.current.setPage(2));
    rerender({ key: "search-b", size: 10 });
    expect(result.current.page).toBe(1);
    expect(result.current.pageCount).toBe(5);
  });

  it("shows everything on one page with the all size", () => {
    const { result } = renderHook(() => usePagedItems(items, "all", "k"));
    expect(result.current.pageItems).toHaveLength(42);
    expect(result.current.pageCount).toBe(1);
    expect(result.current.to).toBe(42);
  });
});
