import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { getSwipeTabTarget, useSwipeTabs } from "@/components/app-shell/swipe-tabs";

describe("swipe-tabs registry (iteration #20)", () => {
  it("registers a target on mount and clears it on unmount", () => {
    expect(getSwipeTabTarget()).toBeNull();
    const { unmount } = renderHook(() =>
      useSwipeTabs({ values: ["a", "b"], current: "a", step: () => undefined }),
    );
    expect(getSwipeTabTarget()?.values).toEqual(["a", "b"]);
    unmount();
    expect(getSwipeTabTarget()).toBeNull();
  });

  it("exposes fresh options without re-registering (ref, not snapshot)", () => {
    const steps: number[] = [];
    const { rerender } = renderHook(
      ({ current }: { current: string }) =>
        useSwipeTabs({
          values: ["a", "b", "c"],
          current,
          step: (delta) => steps.push(delta),
        }),
      { initialProps: { current: "a" } },
    );
    const target = getSwipeTabTarget();
    expect(target).not.toBeNull();
    // The live target reflects the latest render's current value.
    expect(target?.current).toBe("a");
    rerender({ current: "b" });
    expect(getSwipeTabTarget()?.current).toBe("b");
    // Same identity — no re-registration happened.
    expect(getSwipeTabTarget()).toBe(target);
    getSwipeTabTarget()?.step(1);
    expect(steps).toEqual([1]);
  });

  it("the last mounted view wins and cleanup only clears its own registration", () => {
    const first = renderHook(() => useSwipeTabs({ values: ["x"], current: "x", step: () => undefined }));
    const second = renderHook(() => useSwipeTabs({ values: ["y"], current: "y", step: () => undefined }));
    expect(getSwipeTabTarget()?.values).toEqual(["y"]);
    first.unmount(); // an older registration's cleanup must not clear the newer one
    expect(getSwipeTabTarget()?.values).toEqual(["y"]);
    second.unmount();
    expect(getSwipeTabTarget()).toBeNull();
  });
});
