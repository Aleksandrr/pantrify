"use client";

/**
 * Действия строки дела: отметить выполненным / изменить / удалить
 * (разрез chores-tab.tsx, итерация #27).
 */

import { Check, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useExecuteChore } from "./use-household";
import type { ChoreCurrent, ChoreObject } from "@/lib/grocy/schemas/household";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ChoreActions({
  row,
  object,
  onExecute,
  onEdit,
  onDelete,
  canTrack,
  canEdit,
}: {
  row: ChoreCurrent;
  object: ChoreObject | null;
  onExecute: (row: ChoreCurrent) => void;
  onEdit: () => void;
  onDelete: () => void;
  canTrack: boolean;
  canEdit: boolean;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const execute = useExecuteChore();
  return (
    <div className="flex shrink-0 items-center gap-1">
      {canTrack && (
        <Button
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={() => onExecute(row)}
          disabled={execute.isPending}
          aria-label={`${t("markDone")} — ${row.chore_name}`}
        >
          <Check className="size-4" aria-hidden />
          <span className="hidden sm:inline">{t("markDone")}</span>
        </Button>
      )}
      {canEdit && (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "text-muted-foreground hover:text-foreground",
            "size-11 rounded-lg",
            "md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100",
          )}
          onClick={onEdit}
          disabled={object === null}
          aria-label={`${tCommon("edit")} — ${row.chore_name}`}
        >
          <Pencil className="size-4" aria-hidden />
        </Button>
      )}
      {canEdit && (
        <Button
          size="icon"
          variant="ghost"
          className={cn(
            "text-muted-foreground hover:text-destructive",
            "size-11 rounded-lg",
            "md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100",
          )}
          onClick={onDelete}
          aria-label={`${tCommon("remove")} — ${row.chore_name}`}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      )}
    </div>
  );
}
