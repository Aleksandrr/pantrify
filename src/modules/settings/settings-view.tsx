"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Languages, Moon, Palette } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { getSystemInfo } from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { PendingOperations } from "@/modules/offline/pending-operations";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function SettingsView() {
  const t = useTranslations("settings");
  const { theme, setTheme } = useTheme();
  const switchLocale = useLocaleSwitch();
  const { data: connection } = useConnectionStatus();
  const { data: systemInfo } = useQuery({
    queryKey: grocyKeys.systemInfo,
    queryFn: getSystemInfo,
    enabled: connection?.connected === true,
    staleTime: 5 * 60_000,
  });

  const currentLocale = useLocale();

  return (
    <div className="mx-auto max-w-md space-y-6">
      <section className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Languages className="size-4 text-muted-foreground" aria-hidden />
          {t("language")}
        </h2>
        <Select
          value={currentLocale}
          onValueChange={(value) => switchLocale(value as Locale)}
        >
          <SelectTrigger aria-label={t("language")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {locales.map((code) => (
              <SelectItem key={code} value={code}>
                {localeLabels[code]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </section>

      <section className="space-y-2 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <Palette className="size-4 text-muted-foreground" aria-hidden />
          {t("theme")}
        </h2>
        <Select value={theme ?? "system"} onValueChange={setTheme}>
          <SelectTrigger aria-label={t("theme")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="system">{t("themeSystem")}</SelectItem>
            <SelectItem value="light">{t("themeLight")}</SelectItem>
            <SelectItem value="dark">
              <span className="inline-flex items-center gap-2">
                <Moon className="size-3.5" aria-hidden />
                {t("themeDark")}
              </span>
            </SelectItem>
          </SelectContent>
        </Select>
      </section>

      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">{t("instance")}</h2>
        <dl className="space-y-2 text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">URL</dt>
            <dd className="truncate font-mono text-xs">{connection?.baseUrl ?? "—"}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{t("apiVersion")}</dt>
            <dd className="tabular-nums">{systemInfo?.grocy_version.Version ?? "—"}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{t("offlineReady")}</dt>
            <dd>
              <span className="inline-flex items-center gap-1 text-primary">
                <CheckCircle2 className="size-4" aria-hidden />
                PWA
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <PendingOperations />

      <section className="space-y-1 rounded-xl border bg-card p-4">
        <h2 className="text-sm font-semibold">{t("appInfo")}</h2>
        <p className="text-sm text-muted-foreground">{t("appDescription")}</p>
        <p className="text-xs text-muted-foreground">v{process.env.NEXT_PUBLIC_APP_VERSION ?? "0.2.0"}</p>
      </section>
    </div>
  );
}
