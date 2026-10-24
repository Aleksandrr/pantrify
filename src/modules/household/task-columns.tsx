"use client";

/**
 * Колонки таблицы и содержимое строк задач (разрез tasks-tab.tsx, итерация #27):
 * taskColumns — режим таблицы ListView, TaskRowContent — карточный/компактный.
 */

import { Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { TaskDueBadge, UserChip } from "./household-ui";
import { taskDueStatus } from "./household-logic";
import type { TaskCategory, TaskObject } from "@/lib/grocy/schemas/household";
import type { ListColumn } from "@/components/list/list-views";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

/** Table columns for the tasks list (used by ListView's table mode). */
export function taskColumns({
  t,
  tCommon,
  categoryById,
  userNameById,
  now,
  canComplete,
  canEdit,
  onComplete,
  onEdit,
  onDelete,
  isPending,
}: {
  t: ReturnType<typeof useTranslations>;
  tCommon: ReturnType<typeof useTranslations>;
  categoryById: Map<number, TaskCategory>;
  userNameById: Map<number, string>;
  now: Date;
  canComplete: boolean;
  canEdit: boolean;
  onComplete: (row: TaskObject) => void;
  onEdit: (row: TaskObject) => void;
  onDelete: (row: TaskObject) => void;
  isPending: boolean;
}): ListColumn<TaskObject>[] {
  return [
    {
      header: t("taskNameLabel"),
      filterText: (row) => row.name,
      sortValue: (row) => row.name,
      cell: (row) => (
        <span className="flex items-center gap-2.5">
          {canComplete && (
            <Checkbox
              checked={false}
              onCheckedChange={() => onComplete(row)}
              disabled={isPending}
              aria-label={`${t("markDone")} — ${row.name}`}
              className="size-4.5"
            />
          )}
          <button
            type="button"
            onClick={() => onEdit(row)}
            className="max-w-56 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
          >
            {row.name}
          </button>
        </span>
      ),
    },
    {
      header: t("dueDateLabel"),
      filterDate: (row) => row.due_date,
      sortValue: (row) => row.due_date,
      cell: (row) => <TaskDueBadge status={taskDueStatus(row.due_date, now)} dueDate={row.due_date} />,
    },
    {
      header: t("categoryLabel"),
      filterText: (row) => (row.category_id !== null ? (categoryById.get(row.category_id)?.name ?? "") : ""),
      sortValue: (row) => (row.category_id !== null ? (categoryById.get(row.category_id)?.name ?? "") : ""),
      cell: (row) => {
        const category = row.category_id !== null ? categoryById.get(row.category_id) : undefined;
        return category !== undefined ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{category.name}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        );
      },
      hiddenOnMobile: true,
    },
    {
      header: t("assigneeLabel"),
      filterText: (row) =>
        row.assigned_to_user_id !== null ? (userNameById.get(row.assigned_to_user_id) ?? "") : "",
      sortValue: (row) =>
        row.assigned_to_user_id !== null ? (userNameById.get(row.assigned_to_user_id) ?? "") : "",
      cell: (row) =>
        row.assigned_to_user_id !== null ? (
          <UserChip name={userNameById.get(row.assigned_to_user_id) ?? `#${row.assigned_to_user_id}`} />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      hiddenOnMobile: true,
    },
    {
      header: "",
      className: "w-20",
      cell: (row) => (
        <span className="flex justify-end gap-1">
          {canEdit && (
            <Button
              size="icon"
              variant="ghost"
              className="size-11 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
              onClick={() => onEdit(row)}
              aria-label={`${tCommon("edit")} — ${row.name}`}
            >
              <Pencil className="size-4" aria-hidden />
            </Button>
          )}
          {canEdit && (
            <Button
              size="icon"
              variant="ghost"
              className="size-11 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
              onClick={() => onDelete(row)}
              aria-label={`${tCommon("remove")} — ${row.name}`}
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </span>
      ),
    },
  ];
}

/** Row content shared by the cards and compact modes. */
export function TaskRowContent({
  row,
  variant,
  categoryById,
  userNameById,
  now,
  canComplete,
  canEdit,
  onComplete,
  onEdit,
  onDelete,
}: {
  row: TaskObject;
  variant: "card" | "compact";
  categoryById: Map<number, TaskCategory>;
  userNameById: Map<number, string>;
  now: Date;
  canComplete: boolean;
  canEdit: boolean;
  onComplete: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const status = taskDueStatus(row.due_date, now);
  const category = row.category_id !== null ? categoryById.get(row.category_id) : undefined;
  return (
    <>
      {canComplete && (
        <Checkbox
          checked={false}
          onCheckedChange={onComplete}
          aria-label={`${t("markDone")} — ${row.name}`}
          className={variant === "card" ? "size-5" : "size-4"}
        />
      )}
      {variant === "card" ? (
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onEdit}
            className="flex w-full items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span className="truncate">{row.name}</span>
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <TaskDueBadge status={status} dueDate={row.due_date} />
            {category !== undefined && (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">{category.name}</span>
            )}
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={onEdit}
          className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {row.name}
        </button>
      )}
      {variant === "compact" && <TaskDueBadge status={status} dueDate={row.due_date} />}
      {variant === "card" && row.assigned_to_user_id !== null && (
        <div className="hidden lg:block">
          <UserChip name={userNameById.get(row.assigned_to_user_id) ?? `#${row.assigned_to_user_id}`} />
        </div>
      )}
      {canEdit && (
        <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-within:opacity-100">
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "text-muted-foreground hover:text-foreground",
              "size-11 rounded-lg",
            )}
            onClick={onEdit}
            aria-label={`${tCommon("edit")} — ${row.name}`}
          >
            <Pencil className="size-4" aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className={cn(
              "text-muted-foreground hover:text-destructive",
              "size-11 rounded-lg",
            )}
            onClick={onDelete}
            aria-label={`${tCommon("remove")} — ${row.name}`}
          >
            <Trash2 className="size-4" aria-hidden />
          </Button>
        </div>
      )}
    </>
  );
}
