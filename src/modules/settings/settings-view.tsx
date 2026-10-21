"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  CalendarDays,
  Camera,
  ChefHat,
  CheckCircle2,
  HardDrive,
  House,
  Languages,
  Link2,
  Package,
  Palette,
  PanelBottom,
  UserRound,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useRef, useState } from "react";
import { getSystemConfig, getSystemInfo } from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { accents, type Accent } from "@/lib/accent";
import { useAccentSwitch, useActiveAccent } from "@/lib/hooks/use-accent-switch";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { navKey } from "@/components/app-shell/view-router";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { TABBAR_POOL, parseTabSlot, resetTabbar, saveTabbar, tabItemAllowed, useTabbar, type TabSlot, type TabView } from "@/components/app-shell/tabbar";
import { useUserentities } from "@/modules/master-data/use-custom-data";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { PendingOperations } from "@/modules/offline/pending-operations";
import { useShoppingLists } from "@/modules/shopping/use-shopping";
import { useCanHousehold } from "@/modules/user/use-permissions";
import {
  settingBoolean,
  settingNumber,
  settingString,
  useSaveUserSetting,
  useUserSettings,
} from "./use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { ConnectionSection } from "./connection-section";
import { UserAvatar } from "@/modules/user/user-avatar";
import { avatarFileName, useCurrentUser, useSaveAvatar, userDisplayName } from "@/modules/user/use-current-user";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Settings (iteration #11): thematic tabs like the original Grocy settings
 * pages — the per-user UI/UX settings from Grocy's own stock / chores /
 * batteries / tasks / shopping list / recipes settings screens live here and
 * are written straight to the user's Grocy profile (PUT /user/settings/{key}),
 * so they apply in the official app too. System-level settings (users, API
 * keys) are deliberately out of scope.
 */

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
  const switchAccent = useAccentSwitch();
  const active = useActiveAccent();

  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t("accent")}>
      {accents.map((accent) => {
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
                "accent-swatch size-7 rounded-full transition-shadow",
                selected && "ring-2 ring-ring ring-offset-2 ring-offset-card",
              )}
              // Свой цвет для КАЖДОГО свотча (класс .accent-swatch +
              // data-accent-swatch в globals.css): var(--primary) текла —
              // все варианты показывали один цвет активного акцента.
              // CSS-классы детерминированы на SSR и следуют теме сами.
              data-accent-swatch={accent}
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
 *  group behind PUT /users; row update first, file bytes after. Visible only
 *  with USERS_EDIT_SELF (Grocy's own gate for editing your profile). */
function ProfileSection() {
  const t = useTranslations("settings");
  const { can } = usePermissions();
  const { data: user } = useCurrentUser();
  const saveAvatar = useSaveAvatar();
  const fileInput = useRef<HTMLInputElement>(null);

  if (user === null || user === undefined) return null;
  if (!can("USERS_EDIT_SELF")) {
    return (
      <section className="space-y-3 rounded-xl border bg-card p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <UserRound className="size-4 text-muted-foreground" aria-hidden />
          {t("profile")}
        </h2>
        <div className="flex items-center gap-4">
          <UserAvatar user={user} size="lg" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{userDisplayName(user)}</p>
            <p className="text-xs text-muted-foreground">{t("profileNoEdit")}</p>
          </div>
        </div>
      </section>
    );
  }

  const onPickFile = (file: File | undefined): void => {
    if (file === undefined) return;
    saveAvatar.mutate({
      user,
      change: { mode: "replace", file, fileName: avatarFileName(file), oldFileName: user.picture_file_name },
    });
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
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
    </section>
  );
}

/** One Grocy-backed numeric setting (PUT /user/settings/{key}). */
function NumberSetting({
  label,
  settingKey,
  min,
  max,
  fallback,
  step = 1,
}: {
  label: string;
  settingKey: string;
  min: number;
  max: number;
  fallback: number;
  step?: number;
}) {
  const t = useTranslations("settings");
  const { data: settings, isLoading } = useUserSettings();
  const save = useSaveUserSetting();
  const value = settingNumber(settings, settingKey, fallback);
  const [draft, setDraft] = useState<string | null>(null);

  const commit = (): void => {
    if (draft === null) return;
    const parsed = Number(draft);
    if (Number.isFinite(parsed)) {
      const clamped = Math.min(max, Math.max(min, parsed));
      if (clamped !== value) save.mutate({ key: settingKey, value: clamped });
    }
    setDraft(null);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b pb-3 last:border-b-0 last:pb-0">
      <Label htmlFor={`setting-${settingKey}`} className="text-sm font-normal">
        {label}
      </Label>
      <Input
        id={`setting-${settingKey}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        disabled={isLoading || save.isPending}
        value={draft ?? String(value)}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit();
        }}
        className="h-9 w-24 text-right tabular-nums"
      />
      {save.isPending && save.variables?.key === settingKey && (
        <span className="sr-only" role="status">
          {t("saving")}
        </span>
      )}
    </div>
  );
}

/** One Grocy-backed boolean setting. */
function SwitchSetting({
  label,
  settingKey,
  fallback,
}: {
  label: string;
  settingKey: string;
  fallback: boolean;
}) {
  const { data: settings, isLoading } = useUserSettings();
  const save = useSaveUserSetting();
  const value = settingBoolean(settings, settingKey, fallback);
  const busy = save.isPending && save.variables?.key === settingKey;

  return (
    <label className="flex cursor-pointer items-center justify-between gap-x-4 border-b pb-3 text-sm last:border-b-0 last:pb-0">
      <span className="min-w-0 font-normal">{label}</span>
      <Checkbox
        checked={value}
        disabled={isLoading || busy}
        onCheckedChange={(checked) => save.mutate({ key: settingKey, value: checked === true })}
        aria-label={label}
      />
    </label>
  );
}

/** One Grocy-backed color setting (calendar event colors). */
function ColorSetting({
  label,
  settingKey,
  fallback,
}: {
  label: string;
  settingKey: string;
  fallback: string;
}) {
  const { data: settings, isLoading } = useUserSettings();
  const save = useSaveUserSetting();
  const value = settingString(settings, settingKey, fallback);

  return (
    <label className="flex items-center justify-between gap-x-4 border-b pb-3 text-sm last:border-b-0 last:pb-0">
      <span className="flex min-w-0 items-center gap-2 font-normal">
        <span className="size-3.5 shrink-0 rounded-full border" style={{ backgroundColor: value }} aria-hidden />
        {label}
      </span>
      <span className="relative inline-flex">
        <input
          type="color"
          value={value}
          disabled={isLoading || save.isPending}
          onChange={(event) => save.mutate({ key: settingKey, value: event.target.value })}
          aria-label={label}
          className="size-9 cursor-pointer rounded-lg border bg-background p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
      </span>
    </label>
  );
}

/** The auto-add shopping list selector (Grocy's shopping list settings). */
function ShoppingListSetting() {
  const t = useTranslations("settings");
  const { data: settings } = useUserSettings();
  const save = useSaveUserSetting();
  const { data: lists } = useShoppingLists();
  const value = settingNumber(settings, "shopping_list_auto_add_below_min_stock_amount_list_id", 1);

  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b pb-3 last:border-b-0 last:pb-0">
      <Label htmlFor="setting-shopping-list" className="text-sm font-normal">
        {t("shoppingAutoAddList")}
      </Label>
      <Select
        value={String(value)}
        onValueChange={(next) => save.mutate({ key: "shopping_list_auto_add_below_min_stock_amount_list_id", value: Number(next) })}
      >
        <SelectTrigger id="setting-shopping-list" className="h-9 w-44" aria-label={t("shoppingAutoAddList")}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {(lists ?? []).map((list) => (
            <SelectItem key={list.id} value={String(list.id)}>
              {list.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Bottom bar slots (iteration #18 + #20): the four mobile navigation slots
 *  and their order. Besides the pool views, a CUSTOM ASSET SECTION can be
 *  pinned to a slot («Своё» group in each select) — one tap from the bar
 *  straight into that section, no detour through «Ещё». Selecting a value
 *  that already occupies another slot swaps the two — ordering without
 *  drag-and-drop. Stored per-device (localStorage), unlike the Grocy-synced
 *  settings above. */
function TabbarSection() {
  const t = useTranslations("settings");
  const tNav = useTranslations("nav");
  const tabbar = useTabbar();
  const { can } = usePermissions();
  const canHousehold = useCanHousehold();
  const { data: userentities } = useUserentities();
  const available = TABBAR_POOL.filter((item) => tabItemAllowed(item, can, canHousehold));
  // The pinnable sections — the same show_in-sidebar gate as the sidebar and
  // the «Ещё» sheet, so the three surfaces always agree.
  const sidebarEntities = (userentities ?? []).filter(
    (entity) => entity.show_in_sidebar_menu === true && can("MASTER_DATA_EDIT"),
  );

  const setSlot = (index: number, next: TabSlot): void => {
    const currentSlots = [...tabbar];
    // Resolve the occupied slot BEFORE overwriting — indexOf afterwards would
    // find the just-assigned slot itself.
    const other = next === currentSlots[index] ? -1 : currentSlots.indexOf(next);
    const displaced = currentSlots[index] ?? next;
    currentSlots[index] = next;
    if (other !== -1 && other !== index) currentSlots[other] = displaced;
    saveTabbar(currentSlots);
  };

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold">
        <PanelBottom className="size-4 text-muted-foreground" aria-hidden />
        {t("sectionTabbar")}
      </h2>
      <div>
        {tabbar.map((slot, index) => {
          // A view outside the permission scope keeps its slot visible but
          // is not offered as a choice anywhere (same gate as the bar).
          const options = available.some((item) => item.view === slot)
            ? available
            : // Only a VIEW outside the permission scope joins the root
              // options (so its slot keeps a label). An entity slot must
              // never land here — it duplicated the «Своё» group entry: two
              // SelectItems with one value, both checked, the trigger glueing
              // both labels (one an untranslated nav.entity key).
              [...available, ...(slot.startsWith("entity:") ? [] : [{ view: slot as TabView }])];
          const currentEntity = slot.startsWith("entity:")
            ? sidebarEntities.find((entity) => `entity:${entity.name}` === slot)
            : undefined;
          return (
            <div
              key={index}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-b pb-3 last:border-b-0 last:pb-0"
            >
              <Label htmlFor={`tabbar-slot-${index}`} className="text-sm font-normal">
                {t("tabbarSlot", { n: index + 1 })}
              </Label>
              <Select value={slot} onValueChange={(next) => setSlot(index, parseTabSlot(next) ?? slot)}>
                <SelectTrigger id={`tabbar-slot-${index}`} className="h-9 w-44" aria-label={t("tabbarSlot", { n: index + 1 })}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {options.map((item) => (
                    <SelectItem key={item.view} value={item.view}>
                      {tNav(navKey(item.view))}
                    </SelectItem>
                  ))}
                  {/* Custom asset sections — a separate group, in list form. */}
                  {sidebarEntities.length > 0 && (
                    <SelectGroup>
                      <SelectLabel>{tNav("assets")}</SelectLabel>
                      {sidebarEntities.map((entity) => (
                        <SelectItem key={entity.name} value={`entity:${entity.name}`}>
                          {entity.caption}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {/* A dangling entity slot (its userentity vanished) stays
                      selectable so the user can reassign it — labelled with a
                      clear localized string, never the raw slug. Known
                      entities live ONLY in the «Своё» group above. */}
                  {slot.startsWith("entity:") && currentEntity === undefined && (
                    <SelectItem value={slot}>{t("tabbarMissingSection", { slug: slot.slice("entity:".length) })}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t("tabbarHint")}</p>
        <Button variant="outline" size="sm" onClick={resetTabbar} className="shrink-0">
          {t("tabbarReset")}
        </Button>
      </div>
    </section>
  );
}

/** Hint shown above the Grocy-backed setting groups. */
function GrocySettingsHint({ connected }: { connected: boolean }) {
  const t = useTranslations("settings");
  if (!connected) {
    return (
      <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
        {t("grocySettingsOffline")}
      </p>
    );
  }
  return <p className="text-xs text-muted-foreground">{t("grocySettingsHint")}</p>;
}

/** Settings tab values, in strip order (the primary strip is the swipe
 *  target — iteration #20). */
const SETTINGS_TABS = [
  "general",
  "navigation",
  "stock",
  "household",
  "recipes",
  "calendar",
  "profile",
  "connection",
] as const;
type SettingsTab = (typeof SETTINGS_TABS)[number];

export function SettingsView() {
  const t = useTranslations("settings");
  const [tab, setTab] = useState<SettingsTab>("general");
  // The primary strip is the swipe target (iteration #20).
  useSwipeTabs({
    values: SETTINGS_TABS,
    current: tab,
    step: (delta) => {
      const next = SETTINGS_TABS[SETTINGS_TABS.indexOf(tab) + delta];
      if (next !== undefined) setTab(next);
    },
  });
  const { theme, setTheme } = useTheme();
  const switchLocale = useLocaleSwitch();
  const { data: connection } = useConnectionStatus();
  const connected = connection?.connected === true;
  const { data: systemInfo } = useQuery({
    queryKey: grocyKeys.systemInfo,
    queryFn: getSystemInfo,
    enabled: connected,
    staleTime: 5 * 60_000,
  });
  const { data: systemConfig } = useQuery({
    queryKey: grocyKeys.systemConfig,
    queryFn: getSystemConfig,
    enabled: connected,
    staleTime: 5 * 60_000,
  });
  const currency = systemConfig?.CURRENCY;

  const currentLocale = useLocale();

  return (
    <div className="mx-auto max-w-3xl">
      <Tabs
        value={tab}
        onValueChange={(next) => {
          if (SETTINGS_TABS.includes(next as SettingsTab)) setTab(next as SettingsTab);
        }}
      >
        <TabsList>
          <TabsTrigger value="general">{t("tabGeneral")}</TabsTrigger>
          {/* Нижняя панель существует только на мобилках — настройка не
              имеет смысла на десктопе, триггер скрыт от lg и выше. */}
          <TabsTrigger value="navigation" className="lg:hidden">
            {t("tabNavigation")}
          </TabsTrigger>
          <TabsTrigger value="stock">{t("tabStock")}</TabsTrigger>
          <TabsTrigger value="household">{t("tabHousehold")}</TabsTrigger>
          <TabsTrigger value="recipes">{t("tabRecipes")}</TabsTrigger>
          <TabsTrigger value="calendar">{t("tabCalendar")}</TabsTrigger>
          <TabsTrigger value="profile">{t("tabProfile")}</TabsTrigger>
          <TabsTrigger value="connection">{t("tabConnection")}</TabsTrigger>
        </TabsList>

        {/* ── Общие: локальные внешний вид и язык ─────────────────────────── */}
        <TabsContent value="general" className="mt-4 space-y-4">
          <section className="space-y-3 rounded-xl border bg-card p-4">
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
            <Select value={currentLocale} onValueChange={(value) => switchLocale(value as Locale)}>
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

        </TabsContent>

        {/* ── Навигация: слоты нижней панели (локально, устройство) ─────── */}
        <TabsContent value="navigation" className="mt-4 space-y-4">
          <TabbarSection />
        </TabsContent>

        {/* ── Склад: настройки Grocy для склада ───────────────────────────── */}
        <TabsContent value="stock" className="mt-4 space-y-4">
          <GrocySettingsHint connected={connected} />
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Package className="size-4 text-muted-foreground" aria-hidden />
              {t("sectionStock")}
            </h2>
            <NumberSetting label={t("stockDueSoonDays")} settingKey="stock_due_soon_days" min={0} max={365} fallback={5} />
            <NumberSetting label={t("stockDefaultPurchaseAmount")} settingKey="stock_default_purchase_amount" min={0} max={1000} fallback={0} />
            <NumberSetting label={t("stockDefaultConsumeAmount")} settingKey="stock_default_consume_amount" min={0} max={1000} fallback={1} />
            <NumberSetting label={t("decimalPlacesAmounts")} settingKey="stock_decimal_places_amounts" min={0} max={9} fallback={3} />
            <NumberSetting label={t("decimalPlacesPricesInput")} settingKey="stock_decimal_places_prices_input" min={0} max={9} fallback={2} />
            <NumberSetting label={t("decimalPlacesPricesDisplay")} settingKey="stock_decimal_places_prices_display" min={0} max={9} fallback={2} />
          </section>
        </TabsContent>

        {/* ── Дом и покупки ──────────────────────────────────────────────── */}
        <TabsContent value="household" className="mt-4 space-y-4">
          <GrocySettingsHint connected={connected} />
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <House className="size-4 text-muted-foreground" aria-hidden />
              {t("sectionHousehold")}
            </h2>
            <NumberSetting label={t("choresDueSoonDays")} settingKey="chores_due_soon_days" min={0} max={365} fallback={5} />
            <NumberSetting label={t("batteriesDueSoonDays")} settingKey="batteries_due_soon_days" min={0} max={365} fallback={5} />
            <NumberSetting label={t("tasksDueSoonDays")} settingKey="tasks_due_soon_days" min={0} max={365} fallback={5} />
          </section>
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Boxes className="size-4 text-muted-foreground" aria-hidden />
              {t("sectionShopping")}
            </h2>
            <SwitchSetting
              label={t("shoppingAutoAddBelowMin")}
              settingKey="shopping_list_auto_add_below_min_stock_amount"
              fallback={false}
            />
            <ShoppingListSetting />
          </section>
        </TabsContent>

        {/* ── Рецепты ─────────────────────────────────────────────────────── */}
        <TabsContent value="recipes" className="mt-4 space-y-4">
          <GrocySettingsHint connected={connected} />
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <ChefHat className="size-4 text-muted-foreground" aria-hidden />
              {t("sectionRecipes")}
            </h2>
            <SwitchSetting
              label={t("recipeGroupByProductGroup")}
              settingKey="recipe_ingredients_group_by_product_group"
              fallback={false}
            />
          </section>
        </TabsContent>

        {/* ── Календарь: цвета событий ───────────────────────────────────── */}
        <TabsContent value="calendar" className="mt-4 space-y-4">
          <GrocySettingsHint connected={connected} />
          <section className="space-y-3 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
              {t("sectionCalendar")}
            </h2>
            <ColorSetting label={t("calendarColorProducts")} settingKey="calendar_color_products" fallback="#007bff" />
            <ColorSetting label={t("calendarColorTasks")} settingKey="calendar_color_tasks" fallback="#28a745" />
            <ColorSetting label={t("calendarColorChores")} settingKey="calendar_color_chores" fallback="#ffc107" />
            <ColorSetting label={t("calendarColorBatteries")} settingKey="calendar_color_batteries" fallback="#17a2b8" />
            <ColorSetting label={t("calendarColorMealPlan")} settingKey="calendar_color_meal_plan" fallback="#6c757d" />
          </section>
        </TabsContent>

        {/* ── Профиль ─────────────────────────────────────────────────────── */}
        <TabsContent value="profile" className="mt-4">
          <ProfileSection />
        </TabsContent>

        {/* ── Подключение ─────────────────────────────────────────────────── */}
        <TabsContent value="connection" className="mt-4 space-y-4">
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
                <dt className="text-muted-foreground">{t("currencyLabel")}</dt>
                <dd>{currency ?? "—"}</dd>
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
          <section className="space-y-2 rounded-xl border bg-card p-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <HardDrive className="size-4 text-muted-foreground" aria-hidden />
              {t("storageTitle")}
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex flex-col gap-0.5">
                <span className="font-medium">{t("storageDeviceTitle")}</span>
                <span className="text-xs text-muted-foreground">{t("storageDeviceBody")}</span>
              </li>
              <li className="flex flex-col gap-0.5">
                <span className="font-medium">{t("storageGrocyTitle")}</span>
                <span className="text-xs text-muted-foreground">{t("storageGrocyBody")}</span>
              </li>
              <li className="flex flex-col gap-0.5">
                <span className="font-medium">{t("storageConnectionTitle")}</span>
                <span className="text-xs text-muted-foreground">{t("storageConnectionBody")}</span>
              </li>
            </ul>
          </section>

          <PendingOperations />

          <section className="space-y-1 rounded-xl border bg-card p-4">
            <h2 className="text-sm font-semibold">{t("appInfo")}</h2>
            <p className="text-sm text-muted-foreground">{t("appDescription")}</p>
            <p className="text-xs text-muted-foreground">v{process.env.NEXT_PUBLIC_APP_VERSION ?? "dev"}</p>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
