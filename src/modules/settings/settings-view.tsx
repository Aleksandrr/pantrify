"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Languages, Link2, MoonStar } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { getSystemInfo } from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { accentSwatches, accents, defaultAccent, type Accent } from "@/lib/accent";
import { useAccentSwitch } from "@/lib/hooks/use-accent-switch";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { PendingOperations } from "@/modules/offline/pending-operations";
import { ConnectionSection } from "./connection-section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

const accentLabelKeys = {
  terracotta: "accentTerracotta",
  emerald: "accentEmerald",
  lagoon: "accentLagoon",
  indigo: "accentIndigo",
  plum: "accentPlum",
  raspberry: "accentRaspberry",
  graphite: "accentGraphite",
} as const;

function accentLabelKey(accent: Accent): (typeof accentLabelKeys)[Accent] {
  return accentLabelKeys[accent];
}

function AccentPicker() {
  const t = useTranslations("settings");
  const { resolvedTheme } = useTheme();
  const switchAccent = useAccentSwitch();

  const active: Accent = (typeof document !== "undefined"
    ? (document.documentElement.dataset.accent as Accent | undefined)
    : undefined) ?? defaultAccent;

  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("accent")}>
      {accents.map((accent) => {
        const color = resolvedTheme === "dark" ? accentSwatches[accent].dark : accentSwatches[accent].light;
        const selected = active === accent;
        return (
          <button
            key={accent}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={t(accentLabelKey(accent))}
            onClick={() => switchAccent(accent)}
            className={cn(
              "flex w-16 flex-col items-center gap-1.5 rounded-lg p-2 transition-colors",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              selected ? "bg-accent" : "hover:bg-accent/60",
            )}
          >
            <span
              className={cn(
                "size-7 rounded-full transition-shadow",
                selected && "ring-2 ring-ring ring-offset-2 ring-offset-card",
              )}
              style={{ backgroundColor: color }}
              aria-hidden
            />
            <span className={cn("truncate text-[11px] leading-tight", selected ? "font-medium" : "text-muted-foreground")}>
              {t(accentLabelKey(accent))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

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
    <div className="mx-auto max-w-4xl">
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <MoonStar className="size-4 text-muted-foreground" aria-hidden />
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
                <span className="inline-flex items-center gap-2">{t("themeDark")}</span>
              </SelectItem>
            </SelectContent>
          </Select>
          <div className="space-y-2 pt-1">
            <p className="text-sm font-medium">{t("accent")}</p>
            <AccentPicker />
          </div>
        </section>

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

        <ConnectionSection />

        <section className="space-y-2 rounded-xl border bg-card p-4">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Link2 className="size-4 text-muted-foreground" aria-hidden />
            {t("instance")}
          </h2>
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
                <span className="inline-flex items-center gap-1 text-success">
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
          <p className="text-xs text-muted-foreground">v{process.env.NEXT_PUBLIC_APP_VERSION ?? "0.3.0"}</p>
        </section>
      </div>
    </div>
  );
}
