"use client";

import { NextIntlClientProvider } from "next-intl";
import { LoginScreen } from "@/modules/connection/login-screen";
import { Providers } from "@/components/providers";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { localeLabels, type Locale } from "@/i18n/config";
import type { AppMessages } from "@/i18n/server";

/**
 * Client root for the login screen (iteration #53) — the mirror of AppRoot
 * for the unauthenticated state. Only the namespaces the screen needs are
 * shipped to the browser; the full app bundle never loads before login.
 * Providers gives the screen the same QueryClient (login mutation) and
 * theme (light/dark) machinery the app shell uses.
 */
export function LoginRoot({
  locale,
  messages,
  mode,
  envUrl,
}: {
  locale: string;
  messages: Pick<AppMessages, "app" | "common" | "login">;
  mode: "url+key" | "key";
  envUrl: string | null;
}) {
  const switchLocale = useLocaleSwitch();
  const other: Locale = locale === "ru" ? "en" : "ru";
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <Providers>
        {/* Language is reachable before login: the settings screen is behind
            the gate, so the switch lives right on the login page. */}
        <button
          type="button"
          onClick={() => switchLocale(other)}
          className="fixed right-4 top-4 z-10 rounded-lg border bg-background/80 px-2.5 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {localeLabels[other]}
        </button>
        <LoginScreen mode={mode} envUrl={envUrl} />
      </Providers>
    </NextIntlClientProvider>
  );
}
