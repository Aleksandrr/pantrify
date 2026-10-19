"use client";

import { cn } from "@/lib/utils";
import { assetIconName, DEFAULT_ASSET_ICON, FA_TO_LUCIDE } from "./asset-icons";

/** Lucide glyph for a Grocy userentity (its icon_css_class or the fallback).
 *  Map member access keeps the icon reference stable across renders. */
export function AssetIcon({
  cssClass,
  className,
}: {
  cssClass: string | null | undefined;
  className?: string;
}) {
  const name = assetIconName(cssClass);
  const Icon = name !== null ? (FA_TO_LUCIDE[name] ?? DEFAULT_ASSET_ICON) : DEFAULT_ASSET_ICON;
  return <Icon className={cn("shrink-0", className)} aria-hidden />;
}
