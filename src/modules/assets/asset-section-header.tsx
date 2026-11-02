"use client";

import { MoreHorizontal, Pencil, Plus, Settings2, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { AssetIcon } from "./asset-icon";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Userentity } from "@/lib/grocy/schemas/custom";

/** Section page header: icon + record count, «new record» and the section
 *  menu (edit / manage fields / import records / delete with journal
 *  warning). Extracted from AssetView (plans/026). */
export function AssetSectionHeader({
  entity,
  canEdit,
  visibleCount,
  onNewRecord,
  onEditEntity,
  onManageFields,
  onDeleteEntity,
  onImportRecords,
}: {
  entity: Userentity;
  canEdit: boolean;
  visibleCount: number;
  onNewRecord: () => void;
  onEditEntity: () => void;
  onManageFields: () => void;
  onDeleteEntity: () => void;
  /** Record import (iteration #66); undefined hides the menu item — a
   *  section without fields has nothing to import. */
  onImportRecords?: (() => void) | undefined;
}) {
  const t = useTranslations("assets");
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <AssetIcon cssClass={entity.icon_css_class} className="size-5.5" />
        </span>
        {/* The section NAME lives in the app bar (h1) — repeating it here
            showed the caption twice in a row on mobile. The count + icon
            keep the body header meaningful on its own. */}
        <p className="min-w-0 text-xs text-muted-foreground" role="status">
          {t("recordCount", { count: visibleCount })}
        </p>
      </div>
      <div className="flex items-center gap-1.5">
        {canEdit && (
          <Button size="sm" onClick={onNewRecord}>
            <Plus className="size-4" aria-hidden />
            {t("newRecord")}
          </Button>
        )}
        {canEdit && (
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={t("entityMenu")}
              className="flex size-8 items-center justify-center rounded-lg border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <MoreHorizontal className="size-4" aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={onEditEntity}>
                <Pencil className="size-4" aria-hidden />
                {t("entityEdit")}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={onManageFields}>
                <Settings2 className="size-4" aria-hidden />
                {t("manageFields")}
              </DropdownMenuItem>
              {onImportRecords !== undefined && (
                <DropdownMenuItem onSelect={onImportRecords}>
                  <Upload className="size-4" aria-hidden />
                  {t("assetImportMenu")}
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive focus:text-destructive"
                onSelect={onDeleteEntity}
              >
                <Trash2 className="size-4" aria-hidden />
                {t("entityDelete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
