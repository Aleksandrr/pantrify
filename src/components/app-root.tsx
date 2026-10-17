"use client";

import { NextIntlClientProvider } from "next-intl";
import { AppShell } from "@/components/app-shell/app-shell";
import { Providers } from "@/components/providers";
import type { AppMessages } from "@/i18n/server";

export function AppRoot({ locale, messages }: { locale: string; messages: AppMessages }) {
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <Providers>
        <AppShell />
      </Providers>
    </NextIntlClientProvider>
  );
}
