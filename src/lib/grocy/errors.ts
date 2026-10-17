"use client";

import { useTranslations } from "next-intl";
import { GrocyApiError } from "./client";

/** Maps GrocyApiError codes to localized UI messages (no raw internals, OWASP A10). */

export function translateGrocyError(error: unknown, t: ReturnType<typeof useTranslations>): string {
  if (error instanceof GrocyApiError) {
    if (error.serverMessage !== null && (error.code === "bad_request" || error.code === "not_found")) {
      return error.serverMessage;
    }
    switch (error.code) {
      case "network":
        return t("networkError");
      case "timeout":
        return t("networkError");
      case "unauthorized":
        return t("unauthorized");
      case "no_connection":
        return t("networkError");
      case "server":
        return t("serverError");
      case "invalid_data":
        return t("invalidData");
      case "validation":
        return error.message;
      default:
        return t("error");
    }
  }
  return t("error");
}
