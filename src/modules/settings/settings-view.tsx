"use client";

import { useQuery } from "@tanstack/react-query";
import { Camera, CheckCircle2, Languages, Link2, MoonStar, UserRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRef } from "react";
import { getSystemInfo } from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { accentSwatches, accents, type Accent } from "@/lib/accent";
import { useAccentSwitch, useActiveAccent } from "@/lib/hooks/use-accent-switch";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { PendingOperations } from "@/modules/offline/pending-operations";
import { ConnectionSection } from "./connection-section";
import { UserAvatar } from "@/modules/user/user-avatar";
import { avatarFileName, useCurrentUser, useSaveAvatar, userDisplayName } from "@/modules/user/use-current-user";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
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
  const active = useActiveAccent();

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

/** Profile card (iteration #10): avatar upload/remove — Grocy's userpictures
 *  group behind PUT /users; row update first, file bytes after. */
function ProfileSection() {
  const t = useTranslations("settings");
  const { data: user } = useCurrentUser();
  const saveAvatar = useSaveAvatar();
  const fileInput = useRef<HTMLInputElement>(null);

  if (user === null || user === undefined) return null;

  const onPickFile = (file: File | undefined): void => {
    if (file === undefined) return;
    saveAvatar.mutate({
      user,
      change: { mode: "replace", file, fileName: avatarFileName(file), oldFileName: user.picture_file_name },
    });
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 lg:col-span-2">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <UserRound className="size-4 text-muted-foreground" aria-hidden />
        {t("profile")}
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <UserAvatar user={user} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{userDisplayName(user)}</p>
          <p className="truncate text-xs text-muted-foreground">
            {user.first_name !== null && user.last_name !== null
              ? `${user.first_name} ${user.last_name}`
              : user.username}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label={t("avatarFileInput")}
            onChange={(event) => {
              onPickFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <Button size="sm" variant="outline" disabled={saveAvatar.isPending} onClick={() => fileInput.current?.click()}>
            <Camera className="size-4" aria-hidden />
            {user.picture_file_name !== null ? t("avatarReplace") : t("avatarUpload")}
          </Button>
          {user.picture_file_name !== null && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={saveAvatar.isPending}
              onClick={() => saveAvatar.mutate({ user, change: { mode: "remove", oldFileName: user.picture_file_name } })}
            >
              {t("avatarRemove")}
            </Button>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("profileHint")}</p>
    </section>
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
        <ProfileSection />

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
          <p className="text-xs text-muted-foreground">v{process.env.NEXT_PUBLIC_APP_VERSION ?? "dev"}</p>
        </section>
      </div>
    </div>
  );
}
