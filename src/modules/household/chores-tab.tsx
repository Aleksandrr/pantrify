"use client";

import { Check, ChevronRight, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ChoreDetailDialog } from "./chore-detail-dialog";
import { ChoreFormDialog } from "./household-dialogs";
import { PeriodLabel, RescheduledBadge, ScheduleBadge, UserChip } from "./household-ui";
import { useChoreObjects, useChoresCurrent, useDeleteChore, useExecuteChore } from "./use-household";
import {
  type ChoreFilter,
  type ChoreSort,
  choreCounts,
  filterChores,
  scheduleStatus,
  sortChores,
} from "./household-logic";
import type { ChoreCurrent, ChoreObject } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatDateTime } from "@/lib/format";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { StatCard } from "@/modules/stock/stock-ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ListChecks, CalendarClock, AlertTriangle } from "lucide-react";

/** Chores tab: urgent-first overview with one-tap tracking (plans/005). */
export function ChoresTab({
  focusChoreId = null,
  onFocusHandled,
}: {
  /** Open this chore's detail dialog once data arrives (calendar navigation). */
  focusChoreId?: number | null;
  onFocusHandled?: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const { data: chores, isLoading, isError, error, refetch } = useChoresCurrent();
  const { data: choreObjects } = useChoreObjects();
  const execute = useExecuteChore();
  const remove = useDeleteChore();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ChoreFilter>("all");
  const [sort, setSort] = useState<ChoreSort>("byNext");
  const [detail, setDetail] = useState<ChoreCurrent | null>(null);
  const [formTarget, setFormTarget] = useState<ChoreObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

  // Calendar deep link: the focused chore's dialog is DERIVED from the row
  // list (no effect state) — it appears once data arrives and is dismissed
  // by the same handlers that clear the explicit `detail`.
  const focusRow =
    focusChoreId !== null ? (chores ?? []).find((row) => row.chore_id === focusChoreId) ?? null : null;
  const activeDetail = detail ?? focusRow;
  const dismissFocus = (): void => {
    if (focusRow !== null) onFocusHandled?.();
  };

  const now = useMemo(() => new Date(), []);
  const objectById = useMemo(() => {
    const map = new Map<number, ChoreObject>();
    for (const object of choreObjects ?? []) map.set(object.id, object);
    return map;
  }, [choreObjects]);

  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const filtered = filterChores(chores ?? [], filter, now);
    const searched =
      needle.length === 0 ? filtered : filtered.filter((row) => row.chore_name.toLowerCase().includes(needle));
    return sortChores(searched, sort, now);
  }, [chores, filter, needle, sort, now]);

  const counts = choreCounts(chores ?? [], now);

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

  const onExecute = (row: ChoreCurrent): void => {
    void execute.mutateAsync({ choreId: row.chore_id, choreName: row.chore_name });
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
          <StatCard label={t("choresTotal", { count: counts.total })} value={String(counts.total)} icon={ListChecks} />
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

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-44 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("searchChore")}
            className="pl-9"
            aria-label={t("searchChore")}
            type="search"
          />
        </div>
        <Select value={filter} onValueChange={(value) => setFilter(value as ChoreFilter)}>
          <SelectTrigger className="w-auto" aria-label={t("filterAll")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("filterAll")}</SelectItem>
            <SelectItem value="overdue">{t("filterOverdue")}</SelectItem>
            <SelectItem value="today">{t("filterToday")}</SelectItem>
            <SelectItem value="soon">{t("filterSoon")}</SelectItem>
            <SelectItem value="noSchedule">{t("filterNoSchedule")}</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(value) => setSort(value as ChoreSort)}>
          <SelectTrigger className="hidden w-auto sm:flex" aria-label={t("sortByNext")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="byNext">{t("sortByNext")}</SelectItem>
            <SelectItem value="byName">{t("sortByName")}</SelectItem>
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => setFormTarget(null)}>
          <Plus className="size-4" aria-hidden />
          {t("addChore")}
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="space-y-3 rounded-xl border border-dashed py-10 text-center">
          <p className="text-sm font-medium">{chores === undefined || chores.length === 0 ? t("emptyChores") : tCommon("empty")}</p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map((row) => {
            const object = objectById.get(row.chore_id) ?? null;
            const status = scheduleStatus(row.next_estimated_execution_time, now);
            return (
              <li key={row.chore_id} className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setDetail(row)}
                    className="flex w-full items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="truncate">{row.chore_name}</span>
                    <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    {object !== null && <PeriodLabel chore={object} />}
                    <ScheduleBadge status={status} time={row.next_estimated_execution_time} />
                    {row.is_rescheduled && object?.rescheduled_date !== null && object !== null && (
                      <RescheduledBadge date={object.rescheduled_date} />
                    )}
                    {row.last_tracked_time !== null && (
                      <span className="hidden sm:inline">
                        · {t("lastTracked", { when: formatDateTime(row.last_tracked_time, locale) })}
                      </span>
                    )}
                  </div>
                </div>
                {row.next_execution_assigned_user !== null && (
                  <div className="hidden lg:block">
                    <UserChip name={row.next_execution_assigned_user.display_name ?? row.next_execution_assigned_user.username} />
                  </div>
                )}
                <div className="flex shrink-0 items-center gap-1">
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
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setFormTarget(object)}
                    disabled={object === null}
                    aria-label={`${tCommon("edit")} — ${row.chore_name}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setDeleteTarget({ id: row.chore_id, name: row.chore_name })}
                    aria-label={`${tCommon("remove")} — ${row.chore_name}`}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {activeDetail !== null && (
        <ChoreDetailDialog
          chore={activeDetail}
          onClose={() => {
            setDetail(null);
            dismissFocus();
          }}
          onEdit={(object) => {
            setDetail(null);
            dismissFocus();
            setFormTarget(object);
          }}
        />
      )}
      {formTarget !== undefined && <ChoreFormDialog chore={formTarget} onClose={() => setFormTarget(undefined)} />}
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
