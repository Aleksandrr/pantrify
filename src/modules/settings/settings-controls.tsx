"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  settingBoolean,
  settingNumber,
  settingString,
  useSaveUserSetting,
  useUserSettings,
} from "./use-user-settings";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function NumberSetting({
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
export function SwitchSetting({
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
export function ColorSetting({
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
