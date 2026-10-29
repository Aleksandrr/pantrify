"use client";

import { NextIntlClientProvider } from "next-intl";
import { AppShell } from "@/components/app-shell/app-shell";
import { AppUrlProvider } from "@/components/app-url";
import { Providers } from "@/components/providers";
import { suppressIntlEnvironmentFallback } from "@/i18n/intl-errors";
import type { AppMessages } from "@/i18n/server";

export function AppRoot({
  locale,
  messages,
  appUrl,
  nonce,
}: {
  locale: string;
  messages: AppMessages;
  /** Normalized PUBLIC_APP_URL from the server env (iteration #48) — the
   *  absolute origin embedded into QR-label deep links; null = legacy scheme. */
  appUrl: string | null;
  /** CSP nonce of the current response (iteration #54) — next-themes' inline
   *  theme-init script carries it so the nonce+strict-dynamic policy lets it
   *  run. undefined in dev (blanket unsafe-inline there). */
  nonce?: string | undefined;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages} onError={suppressIntlEnvironmentFallback}>
      <AppUrlProvider value={appUrl}>
        <Providers nonce={nonce}>
          <AppShell />
        </Providers>
      </AppUrlProvider>
    </NextIntlClientProvider>
  );
}
