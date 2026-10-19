"use client";

import { Check, ListTodo, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { TaskFormDialog } from "./household-dialogs";
import { TaskDueBadge, UserChip } from "./household-ui";
import { useCompleteTask, useDeleteTask, useSaveTask, useTasks, useUndoTask, useUsers } from "./use-household";
import { useTaskCategories } from "./use-household";
import { splitTasks, taskCounts, taskDueStatus } from "./household-logic";
import type { TaskCategory, TaskObject } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatDateTime } from "@/lib/format";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { StatCard } from "@/modules/stock/stock-ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CalendarClock } from "lucide-react";

/** Tasks tab: quick capture, one-tap complete, collapsible done section (plans/005). */
export function TasksTab() {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data: tasks, isLoading, isError, error, refetch } = useTasks();
  const { data: categories } = useTaskCategories();
  const { data: users } = useUsers();
  const complete = useCompleteTask();
  const undo = useUndoTask();
  const remove = useDeleteTask();
  const save = useSaveTask();

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [quickName, setQuickName] = useState("");
  const [formTarget, setFormTarget] = useState<TaskObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [doneOpen, setDoneOpen] = useState(false);

  const now = useMemo(() => new Date(), []);
  const categoryById = useMemo(() => {
    const map = new Map<number, TaskCategory>();
    for (const category of categories ?? []) map.set(category.id, category);
    return map;
  }, [categories]);
  const userNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const user of users ?? []) map.set(user.id, user.display_name ?? user.username);
    return map;
  }, [users]);

  const needle = search.trim().toLowerCase();
  const matchesFilters = (row: TaskObject): boolean => {
    if (needle.length > 0 && !row.name.toLowerCase().includes(needle)) return false;
    if (categoryFilter === "none") return row.category_id === null;
    if (categoryFilter !== "all") return row.category_id === Number(categoryFilter);
    return true;
  };

  const { open, done } = useMemo(() => splitTasks(tasks ?? [], now), [tasks, now]);
  const visibleOpen = open.filter(matchesFilters);
  const visibleDone = done.filter(matchesFilters);
  const counts = taskCounts(tasks ?? [], now);

  if (isError) {
    return (
      <Alert variant="destructive" className="mt-4">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const onQuickAdd = (): void => {
    const name = quickName.trim();
    if (name.length === 0) return;
    setQuickName("");
    save.mutate(
      { id: null, name, description: "", dueDate: "", categoryId: "none", assignedToUserId: "none", userfieldValues: null },
      {
        onError: () => setQuickName(name),
      },
    );
  };

  return (
    <div className="space-y-4">
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
          <Skeleton className="h-20 rounded-xl" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label={t("openTasks", { count: counts.total })} value={String(counts.total)} icon={ListTodo} />
          <StatCard
            label={t("overdueCount", { count: counts.overdue })}
            value={String(counts.overdue)}
            icon={AlertTriangle}
            tone={counts.overdue > 0 ? "destructive" : "default"}
          />
          <StatCard
            label={t("dueTodayCount", { count: counts.dueToday })}
            value={String(counts.dueToday)}
            icon={CalendarClock}
            tone={counts.dueToday > 0 ? "warning" : "default"}
          />
        </div>
      )}

      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onQuickAdd();
        }}
      >
        <div className="relative min-w-0 flex-1">
          <Plus
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={quickName}
            onChange={(event) => setQuickName(event.target.value)}
            placeholder={t("newTaskPlaceholder")}
            className="pl-9"
            aria-label={t("newTaskPlaceholder")}
          />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={quickName.trim().length === 0 || save.isPending}>
          {tCommon("add")}
        </Button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchTask")}
            className="pl-9"
            aria-label={t("searchTask")}
            type="search"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-auto" aria-label={t("filterCategory")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("filterAll")}</SelectItem>
            <SelectItem value="none">{t("anyCategory")}</SelectItem>
            {(categories ?? []).map((category) => (
              <SelectItem key={category.id} value={String(category.id)}>
                {category.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => setFormTarget(null)}>
          <Plus className="size-4" aria-hidden />
          {t("addTask")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visibleOpen.length === 0 && visibleDone.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">{tasks === undefined || tasks.length === 0 ? t("emptyTasks") : tCommon("empty")}</p>
        </div>
      ) : (
        <>
          {visibleOpen.length > 0 && (
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {visibleOpen.map((row) => {
                const status = taskDueStatus(row.due_date, now);
                const category = row.category_id !== null ? categoryById.get(row.category_id) : undefined;
                return (
                  <li key={row.id} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30">
                    <Checkbox
                      checked={false}
                      onCheckedChange={() => complete.mutate({ taskId: row.id, taskName: row.name })}
                      disabled={complete.isPending}
                      aria-label={`${t("markDone")} — ${row.name}`}
                      className="size-5"
                    />
                    <div className="min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => setFormTarget(row)}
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
                    {row.assigned_to_user_id !== null && (
                      <div className="hidden lg:block">
                        <UserChip name={userNameById.get(row.assigned_to_user_id) ?? `#${row.assigned_to_user_id}`} />
                      </div>
                    )}
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                        onClick={() => setFormTarget(row)}
                        aria-label={`${tCommon("edit")} — ${row.name}`}
                      >
                        <Pencil className="size-4" aria-hidden />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                        onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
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

          {visibleDone.length > 0 && (
            <section aria-label={t("completedSection")} className="overflow-hidden rounded-xl border bg-card">
              <button
                type="button"
                onClick={() => setDoneOpen((value) => !value)}
                aria-expanded={doneOpen}
                className="flex w-full items-center gap-2 px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <svg viewBox="0 0 24 24" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
                  {doneOpen ? (
                    <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  ) : (
                    <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
                <span className="min-w-0 flex-1 truncate">{t("completedSection")}</span>
                <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                  {visibleDone.length}
                </span>
              </button>
              {doneOpen && (
                <ul className="divide-y border-t">
                  {visibleDone.map((row) => {
                    const category = row.category_id !== null ? categoryById.get(row.category_id) : undefined;
                    return (
                      <li key={row.id} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30">
                        <Checkbox
                          checked
                          onCheckedChange={() => undo.mutate({ taskId: row.id, taskName: row.name })}
                          disabled={undo.isPending}
                          aria-label={`${t("uncompleteTask")} — ${row.name}`}
                          className="size-5"
                        />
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
                            className="size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                            onClick={() => undo.mutate({ taskId: row.id, taskName: row.name })}
                            disabled={undo.isPending}
                            aria-label={`${t("uncompleteTask")} — ${row.name}`}
                          >
                            <RotateCcw className="size-4" aria-hidden />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                            onClick={() => setDeleteTarget({ id: row.id, name: row.name })}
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
          )}
        </>
      )}

      {formTarget !== undefined && (
        <TaskFormDialog
          task={formTarget}
          categories={categories ?? []}
          users={users ?? []}
          onClose={() => setFormTarget(undefined)}
        />
      )}
      {deleteTarget !== null && (
        <DeleteConfirmDialog
          name={deleteTarget.name}
          busy={remove.isPending}
          onConfirm={() => {
            remove.mutate(deleteTarget.id, { onSettled: () => setDeleteTarget(null) });
          }}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
