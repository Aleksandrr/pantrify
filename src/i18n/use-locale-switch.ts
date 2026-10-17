"use client";

import { useRouter } from "next/navigation";
import { localeCookieName, type Locale } from "./config";

export function useLocaleSwitch(): (locale: Locale) => void {
  const router = useRouter();
  return (locale) => {
    document.cookie = `${localeCookieName}=${locale};path=/;max-age=${60 * 60 * 24 * 365};samesite=strict`;
    router.refresh();
  };
}
