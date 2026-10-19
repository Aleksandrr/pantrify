"use client";

import { Boxes } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AssetIcon } from "./asset-icon";
import { FA_TO_LUCIDE } from "./asset-icons";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/**
 * Visual icon picker for custom sections (iteration #11): the user picks a
 * picture, not a CSS class. Each option maps to a Font Awesome name — stored
 * as `fa-solid fa-{name}` so Grocy's own UI (and its sidebar) renders the
 * same icon. Unknown custom classes fall back to the generic box.
 */

interface IconEntry {
  faName: string;
  icon: LucideIcon;
}

/** One entry per lucide glyph (deduplicated), canonical FA name first. */
export const ICON_ENTRIES: IconEntry[] = (
  [
    "box",
    "baby",
    "battery",
    "bike",
    "book",
    "briefcase",
    "camera",
    "car",
    "clock",
    "coffee",
    "coins",
    "dog",
    "dumbbell",
    "film",
    "folder",
    "gamepad",
    "gift",
    "heart",
    "house",
    "key",
    "laptop",
    "leaf",
    "lightbulb",
    "music",
    "paw",
    "plane",
    "printer",
    "shirt",
    "smartphone",
    "smile",
    "star",
    "tag",
    "tv",
    "utensils",
    "wine",
    "wrench",
  ] as const
).map((faName) => ({ faName, icon: FA_TO_LUCIDE[faName] ?? Boxes }));

/** FA name for a stored css class ("fa-solid fa-x", "fa-x", "far fa-x"). */
export function currentIconName(cssClass: string | null): string | null {
  if (cssClass === null || cssClass.trim().length === 0) return null;
  const segments = cssClass
    .toLowerCase()
    .split(/\s+/)
    .filter((segment) => segment.length > 0)
    .reverse();
  for (const segment of segments) {
    const name = segment.replace(/^fa[srbld]?-/, "").replace(/-/g, "");
    if (ICON_ENTRIES.some((entry) => entry.faName === name)) return name;
  }
  return null;
}

/** Stored css class for a picked FA name. */
export function iconCssClass(faName: string | null): string | null {
  return faName === null ? null : `fa-solid fa-${faName}`;
}

const ICON_LABELS = {
  box: "iconBox",
  baby: "iconBaby",
  battery: "iconBattery",
  bike: "iconBike",
  book: "iconBook",
  briefcase: "iconBriefcase",
  camera: "iconCamera",
  car: "iconCar",
  clock: "iconClock",
  coffee: "iconCoffee",
  coins: "iconCoins",
  dog: "iconDog",
  dumbbell: "iconDumbbell",
  film: "iconFilm",
  folder: "iconFolder",
  gamepad: "iconGamepad",
  gift: "iconGift",
  heart: "iconHeart",
  house: "iconHouse",
  key: "iconKey",
  laptop: "iconLaptop",
  leaf: "iconLeaf",
  lightbulb: "iconLightbulb",
  music: "iconMusic",
  paw: "iconPaw",
  plane: "iconPlane",
  printer: "iconPrinter",
  shirt: "iconShirt",
  smartphone: "iconSmartphone",
  smile: "iconSmile",
  star: "iconStar",
  tag: "iconTag",
  tv: "iconTv",
  utensils: "iconUtensils",
  wine: "iconWine",
  wrench: "iconWrench",
} as const;

type IconLabelKey = (typeof ICON_LABELS)[keyof typeof ICON_LABELS] | "iconDefault";

const ICON_LABEL_KEYS: Record<string, IconLabelKey> = ICON_LABELS;

export function IconPicker({
  value,
  onChange,
  disabled = false,
}: {
  /** Stored icon_css_class (free text from Grocy) or null. */
  value: string | null;
  onChange: (next: string | null) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("assets");
  const [open, setOpen] = useState(false);
  const current = currentIconName(value);

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="w-full justify-start gap-2.5 font-normal"
      >
        {current !== null ? (
          <AssetIcon cssClass={iconCssClass(current)} className="size-4.5 text-primary" />
        ) : (
          <Boxes className="size-4.5 text-muted-foreground" aria-hidden />
        )}
        <span className="text-sm font-medium">
          {current !== null ? t(ICON_LABEL_KEYS[current] ?? "iconDefault") : t("iconDefault")}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">{t("iconChange")}</span>
      </Button>

      <Dialog open={open} onOpenChange={(next) => (!next ? setOpen(false) : undefined)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("iconPickerTitle")}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8" role="radiogroup" aria-label={t("iconPickerTitle")}>
            {ICON_ENTRIES.map(({ faName, icon: Icon }) => {
              const selected = current === faName;
              const label = t(ICON_LABEL_KEYS[faName] ?? "iconDefault");
              return (
                <button
                  key={faName}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={label}
                  title={label}
                  onClick={() => {
                    onChange(iconCssClass(faName));
                    setOpen(false);
                  }}
                  className={cn(
                    "flex size-10 items-center justify-center rounded-lg border transition-colors",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                    selected
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 border-t pt-3">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              <Boxes className="size-4" aria-hidden />
              {t("iconDefault")}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t("iconClose")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
