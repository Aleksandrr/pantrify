"use client";

import { NextIntlClientProvider } from "next-intl";
import { AppShell } from "@/components/app-shell/app-shell";
import { AppUrlProvider } from "@/components/app-url";
import { Providers } from "@/components/providers";
import type { AppMessages } from "@/i18n/server";

export function AppRoot({
  locale,
  messages,
  appUrl,
}: {
  locale: string;
  messages: AppMessages;
  /** Normalized PUBLIC_APP_URL from the server env (iteration #48) — the
   *  absolute origin embedded into QR-label deep links; null = legacy scheme. */
  appUrl: string | null;
}) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <AppUrlProvider value={appUrl}>
        <Providers>
          <AppShell />
        </Providers>
      </AppUrlProvider>
    </NextIntlClientProvider>
  );
}
