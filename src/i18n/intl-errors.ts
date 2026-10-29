import type { IntlError } from "next-intl";

/**
 * next-intl onError (iteration #54).
 *
 * ENVIRONMENT_FALLBACK is cosmetic library noise, not an app error: without a
 * globally configured timeZone, the first `useTranslations` on the server (and
 * any keyless date formatting) falls back to the environment default — and
 * use-intl's DEFAULT onError prints it as a scary `Error: ENVIRONMENT_FALLBACK`
 * with a full stack into the server log on every cold render. Dates in this
 * app are formatted client-side per user locale, so the fallback is expected.
 *
 * Real errors (MISSING_MESSAGE, FORMATTING_ERROR, …) stay loud.
 */
export function suppressIntlEnvironmentFallback(error: IntlError): void {
  if (error.code === "ENVIRONMENT_FALLBACK") return;
  console.error(error);
}
