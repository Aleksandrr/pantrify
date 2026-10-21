"use client";

import { useEffect, useRef } from "react";

/**
 * Swipe target registry (iteration #20): a horizontal swipe over the main
 * content switches the CURRENT view's primary segmented control — NOT the
 * bottom bar views (explicit user correction of iteration #18's A3 gesture).
 * The shell's touch handler reads the registry lazily at gesture end, so a
 * view registers its tab strip on mount and the shell needs no knowledge of
 * which views have tabs. Views without a registered strip simply ignore
 * horizontal swipes.
 *
 * Only the PRIMARY strip of a view may register (nested/secondary strips and
 * dialogs must not) — registration is explicit via useSwipeTabs.
 */

/** The contract a view's primary tab strip publishes to the shell. */
export interface SwipeTabTarget {
  /** Ordered tab values in strip order. */
  values: readonly string[];
  /** The currently active value. */
  current: string;
  /** Move to the neighbour tab (+1 = right, -1 = left). No-op at the ends. */
  step: (delta: number) => void;
}

let activeTarget: SwipeTabTarget | null = null;

/** Read at gesture-end time (never during render). */
export function getSwipeTabTarget(): SwipeTabTarget | null {
  return activeTarget;
}

/**
 * Register the view's primary tab strip. The options object may change every
 * render; a ref keeps the live target fresh without re-registering, so the
 * shell always reads the latest values/current/step.
 */
export function useSwipeTabs(target: SwipeTabTarget): void {
  const targetRef = useRef(target);
  useEffect(() => {
    targetRef.current = target;
  }, [target]);
  useEffect(() => {
    const live: SwipeTabTarget = {
      get values() {
        return targetRef.current.values;
      },
      get current() {
        return targetRef.current.current;
      },
      step: (delta: number) => targetRef.current.step(delta),
    };
    activeTarget = live;
    return () => {
      if (activeTarget === live) activeTarget = null;
    };
  }, []);
}
