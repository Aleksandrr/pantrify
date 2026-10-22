"use client";

import { Camera, PanelBottom, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRef } from "react";
import { accents, type Accent } from "@/lib/accent";
import { useAccentSwitch, useActiveAccent } from "@/lib/hooks/use-accent-switch";
import { navKey } from "@/components/app-shell/view-router";
import {
  TABBAR_POOL,
  parseTabSlot,
  resetTabbar,
  saveTabbar,
  tabItemAllowed,
  useTabbar,
  type TabSlot,
  type TabView,
} from "@/components/app-shell/tabbar";
import { useUserentities } from "@/modules/master-data/use-custom-data";
import { useShoppingLists } from "@/modules/shopping/use-shopping";
import { useCanHousehold, usePermissions } from "@/modules/user/use-permissions";
import { settingNumber, useSaveUserSetting, useUserSettings } from "./use-user-settings";
import { UserAvatar } from "@/modules/user/user-avatar";
import { avatarFileName, useCurrentUser, useSaveAvatar, userDisplayName } from "@/modules/user/use-current-user";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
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

export function AccentPicker() {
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
export function ProfileSection() {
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
export function ShoppingListSetting() {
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
export function TabbarSection() {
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
export function GrocySettingsHint({ connected }: { connected: boolean }) {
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
