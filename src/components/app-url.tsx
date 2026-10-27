"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Client-side access to the server-read PUBLIC_APP_URL (iteration #48).
 * Provided once in AppRoot; consumed by the QR label generators. null means
 * "not configured" → labels fall back to the legacy kladovaya:// scheme.
 */

const AppUrlContext = createContext<string | null>(null);

export function AppUrlProvider({ value, children }: { value: string | null; children: ReactNode }) {
  return <AppUrlContext.Provider value={value}>{children}</AppUrlContext.Provider>;
}

export function useAppUrl(): string | null {
  return useContext(AppUrlContext);
}
