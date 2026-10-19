"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { getUserSettings, setUserSetting } from "@/lib/grocy/endpoints/users";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useConnectionStatus } from "@/modules/connection/use-connection";

/**
 * Grocy user settings (iteration #11): the per-user UI/UX settings the
 * original app manages on its settings pages — due-soon horizons, decimal
 * places, calendar colors and so on. GET /user/settings returns the whole
 * map; every change is a PUT /user/settings/{key} with { value } (verified
 * live, 204). These settings travel with the Grocy user, so they apply in
 * the official app and here alike.
 */

export type UserSettingsMap = Record<string, unknown>;

export function useUserSettings() {
  const { data: connection } = useConnectionStatus();
  return useQuery({
    queryKey: grocyKeys.userSettings,
    queryFn: getUserSettings,
    enabled: connection?.connected === true,
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useSaveUserSetting() {
  const tCommon = useTranslations("common");
  const tSettings = useTranslations("settings");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: unknown }) => setUserSetting(key, value),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: grocyKeys.userSettings });
      toast.success(tSettings("settingSaved"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Coercing readers: Grocy mixes numbers, booleans and "1"/"0" strings. */
export function settingNumber(settings: UserSettingsMap | undefined, key: string, fallback: number): number {
  const value = settings?.[key];
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function settingBoolean(settings: UserSettingsMap | undefined, key: string, fallback: boolean): boolean {
  const value = settings?.[key];
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") {
    if (value === "1" || value.toLowerCase() === "true") return true;
    if (value === "0" || value.toLowerCase() === "false") return false;
  }
  return fallback;
}

export function settingString(settings: UserSettingsMap | undefined, key: string, fallback: string): string {
  const value = settings?.[key];
  if (typeof value === "string" && value.length > 0) return value;
  if (typeof value === "number") return String(value);
  return fallback;
}

/** Decimal places from Grocy's stock settings (amounts / displayed prices). */
export function useDecimalPlaces(): { amounts: number; prices: number } {
  const { data: settings } = useUserSettings();
  return {
    amounts: Math.min(9, Math.max(0, settingNumber(settings, "stock_decimal_places_amounts", 3))),
    prices: Math.min(9, Math.max(0, settingNumber(settings, "stock_decimal_places_prices_display", 2))),
  };
}
