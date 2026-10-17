"use client";

import { useRouter } from "next/navigation";
import { accentCookieName, type Accent } from "@/lib/accent";

/** Server-round-trip switch (SSR-stable accent, no FOUC) — mirrors use-locale-switch. */
export function useAccentSwitch(): (accent: Accent) => void {
  const router = useRouter();
  return (accent) => {
    document.cookie = `${accentCookieName}=${accent};path=/;max-age=${60 * 60 * 24 * 365};samesite=strict`;
    router.refresh();
  };
}
