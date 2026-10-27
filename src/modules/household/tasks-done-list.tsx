"use client";

import { Check, RotateCcw, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatDateTime } from "@/lib/format";
import type { TaskCategory, TaskObject } from "@/lib/grocy/schemas/household";

/**
 * Collapsible «Выполненные» section of the tasks tab (plans/005) — moved out
 * of tasks-tab.tsx in iteration #50 for the 500-line budget (RULES.md 1.11);
 * DOM output is byte-identical to the inline version (state lived in the
 * tab's doneOpen before — now it is local, the section is self-contained).
 */
export function TasksDoneSection({
  rows,
  categoryById,
  canUndo,
  undoPending,
  onUndo,
  onDelete,
}: {
  rows: TaskObject[];
  categoryById: Map<number, TaskCategory>;
  canUndo: boolean;
  undoPending: boolean;
  onUndo: (row: TaskObject) => void;
  onDelete: (row: TaskObject) => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  if (rows.length === 0) return null;
  return (
    <section aria-label={t("completedSection")} className="overflow-hidden rounded-xl border bg-card">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          {open ? (
            <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        <span className="min-w-0 flex-1 truncate">{t("completedSection")}</span>
        <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
          {rows.length}
        </span>
      </button>
      {open && (
        <ul className="divide-y border-t">
          {rows.map((row) => {
            const category = row.category_id !== null ? categoryById.get(row.category_id) : undefined;
            return (
              <li key={row.id} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30">
                {canUndo ? (
                  <Checkbox
                    checked
                    onCheckedChange={() => onUndo(row)}
                    disabled={undoPending}
                    aria-label={`${t("uncompleteTask")} — ${row.name}`}
                    className="size-5"
                  />
                ) : (
                  <Check className="size-4 shrink-0 text-emerald-600" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-muted-foreground line-through">{row.name}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <Check className="size-3.5 text-emerald-600" aria-hidden />
                    {row.done_timestamp !== null && (
                      <span className="tabular-nums">{formatDateTime(row.done_timestamp, locale)}</span>
                    )}
                    {category !== undefined && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{category.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-11 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => onUndo(row)}
                    disabled={undoPending}
                    aria-label={`${t("uncompleteTask")} — ${row.name}`}
                  >
                    <RotateCcw className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-11 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => onDelete(row)}
                    aria-label={`${tCommon("remove")} — ${row.name}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
