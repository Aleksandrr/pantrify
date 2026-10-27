"use client";

import { useCallback } from "react";
import { useAppUrl } from "@/components/app-url";
import { buildQrPayload, type QrViewTarget } from "@/lib/qr-deeplink";

/**
 * Payload builder bound to the runtime PUBLIC_APP_URL (iteration #50):
 * every list that gains «QR-коды» builds its labels through this hook —
 * one place decides URL vs legacy kladovaya:// form.
 */
export function useBuildQrPayload(): (target: QrViewTarget) => string {
  const appUrl = useAppUrl();
  return useCallback((target: QrViewTarget) => buildQrPayload(target, appUrl), [appUrl]);
}
