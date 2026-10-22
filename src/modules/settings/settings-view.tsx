"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  CalendarDays,
  ChefHat,
  CheckCircle2,
  HardDrive,
  House,
  Languages,
  Link2,
  Package,
  Palette,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { useState } from "react";
import { getSystemConfig, getSystemInfo } from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { localeLabels, locales, type Locale } from "@/i18n/config";
import { useLocaleSwitch } from "@/i18n/use-locale-switch";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { PendingOperations } from "@/modules/offline/pending-operations";
import { ConnectionSection } from "./connection-section";
import { AccentPicker, GrocySettingsHint, ProfileSection, ShoppingListSetting, TabbarSection } from "./settings-sections";
import { NumberSetting, SwitchSetting, ColorSetting } from "./settings-controls";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/**
 * Settings (iteration #11): thematic tabs like the original Grocy settings
 * pages — the per-user UI/UX settings from Grocy's own stock / chores /
 * batteries / tasks / shopping list / recipes settings screens live here and
 * are written straight to the user's Grocy profile (PUT /user/settings/{key}),
 * so they apply in the official app too. System-level settings (users, API
 * keys) are deliberately out of scope.
 */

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
