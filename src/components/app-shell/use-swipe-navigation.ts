import { useEffect, type RefObject } from "react";
import { getSwipeTabTarget } from "./swipe-tabs";

export function useSwipeNavigation(container: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = container.current;
    if (el === null) return;
    const THRESHOLD_PX = 64;
    const MAX_MS = 800;
    let startX = 0;
    let startY = 0;
    let startedAt = 0;
    let cancelled = false;
    let fired = false;

    const insideHorizontalScroller = (target: EventTarget | null): boolean => {
      let node = target instanceof Element ? target : null;
      while (node !== null && node !== el) {
        const overflowX = window.getComputedStyle(node).overflowX;
        if (overflowX === "auto" || overflowX === "scroll") return true;
        node = node.parentElement;
      }
      return false;
    };

    const onTouchStart = (event: TouchEvent): void => {
      fired = false;
      if (event.touches.length !== 1) {
        cancelled = true;
        return;
      }
      cancelled = insideHorizontalScroller(event.target);
      startX = event.touches[0]?.clientX ?? 0;
      startY = event.touches[0]?.clientY ?? 0;
      startedAt = Date.now();
    };
    const onTouchMove = (event: TouchEvent): void => {
      if (cancelled || fired) return;
      const dx = (event.touches[0]?.clientX ?? 0) - startX;
      const dy = (event.touches[0]?.clientY ?? 0) - startY;
      // A clear vertical intent cancels — the user is scrolling the page.
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) cancelled = true;
    };
    const onTouchEnd = (event: TouchEvent): void => {
      if (cancelled || fired) return;
      const touch = event.changedTouches[0];
      if (touch === undefined) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < THRESHOLD_PX || Math.abs(dx) <= Math.abs(dy) * 2 || Date.now() - startedAt > MAX_MS) return;
      const target = getSwipeTabTarget();
      if (target === null) return;
      const index = target.values.indexOf(target.current);
      if (index === -1) return;
      // Swipe left = the right-hand neighbour, like turning a page.
      const delta = dx < 0 ? 1 : -1;
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= target.values.length) return;
      fired = true;
      target.step(delta);
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("touchend", onTouchEnd, { passive: true });
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
    };
  }, [container]);
}
