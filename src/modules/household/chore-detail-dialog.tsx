"use client";

import { CalendarOff, Check, GitMerge, SkipForward, Undo2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { PeriodLabel, ScheduleBadge, UserfieldFacts } from "./household-ui";
import {
  formatAverageHours,
  scheduleStatus,
} from "./household-logic";
import { MergeChoresDialog, RescheduleChoreDialog } from "./household-dialogs";
import {
  useChoreDetail,
  useChoreLog,
  useChoreObjects,
  useExecuteChore,
  useRescheduleChore,
  useUndoChoreExecution,
  useUsers,
} from "./use-household";
import { RichText } from "./rich-text";
import type { ChoreCurrent, ChoreObject } from "@/lib/grocy/schemas/household";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { useProducts } from "@/modules/stock/use-stock";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

/** Chore details: schedule facts, tracking with custom time, journal + undo. */
export function ChoreDetailDialog({
  chore,
  onClose,
  onEdit,
}: {
  chore: ChoreCurrent;
  onClose: () => void;
  onEdit: (chore: ChoreObject | null) => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const online = useOnlineStatus();
  const { data: choreObjects } = useChoreObjects();
  const { data: log, isLoading: logLoading } = useChoreLog(chore.chore_id);
  const { data: detail } = useChoreDetail(chore.chore_id);
  const { data: users } = useUsers();
  const { data: products } = useProducts();
  const execute = useExecuteChore();
  const undoExecution = useUndoChoreExecution();

  const [customMode, setCustomMode] = useState(false);
  const [customTime, setCustomTime] = useState("");
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);

  const object = useMemo(
    () => (choreObjects ?? []).find((row) => row.id === chore.chore_id) ?? null,
    [choreObjects, chore.chore_id],
  );
  const otherChores = useMemo(
    () => (choreObjects ?? []).filter((row) => row.id !== chore.chore_id),
    [choreObjects, chore.chore_id],
  );
  const reschedule = useRescheduleChore();
  const userName = useMemo(() => {
    const map = new Map<number, string>();
    for (const user of users ?? []) map.set(user.id, user.display_name ?? user.username);
    return (id: number | null) => (id !== null ? (map.get(id) ?? t("doneByUnknown")) : t("doneByUnknown"));
  }, [users, t]);
  const productName = useMemo(() => {
    const map = new Map<number, string>();
    for (const product of products ?? []) map.set(product.id, product.name);
    return (id: number | null) => (id !== null ? (map.get(id) ?? null) : null);
  }, [products]);

  const status = scheduleStatus(chore.next_estimated_execution_time, new Date());

  const submit = (skipped: boolean): void => {
    const trackedTime =
      customMode && customTime.length >= 16 ? customTime.replace("T", " ").padEnd(19, ":00").slice(0, 19) : undefined;
    void execute.mutateAsync({ choreId: chore.chore_id, choreName: chore.chore_name, trackedTime, skipped });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span className="min-w-0 truncate">{chore.chore_name}</span>
            <ScheduleBadge status={status} time={chore.next_estimated_execution_time} />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5 text-sm text-muted-foreground">
            {object !== null && (
              <p className="flex items-center gap-2">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground/70">
                  {t("scheduleLabel")}:
                </span>
                <PeriodLabel chore={object} className="text-foreground" />
              </p>
            )}
            <p>
              {chore.last_tracked_time !== null
                ? t("lastTracked", { when: formatDateTime(chore.last_tracked_time, locale) })
                : t("neverTracked")}
            </p>
            {detail !== undefined && detail.tracked_count > 0 && (
              <p>
                {t("trackedCount", { count: detail.tracked_count })}
                {detail.average_execution_frequency_hours !== null &&
                  detail.average_execution_frequency_hours > 0 &&
                  ` · ${t("averageFrequency", { value: formatAverageHours(detail.average_execution_frequency_hours, locale) })}`}
              </p>
            )}
            {chore.next_execution_assigned_user !== null && (
              <p>{t("assignedTo", { name: chore.next_execution_assigned_user.display_name ?? chore.next_execution_assigned_user.username })}</p>
            )}
            {object !== null && object.rescheduled_date !== null && (
              <p className="flex flex-wrap items-center gap-2">
                <span>
                  {t("rescheduledFact", {
                    when: object.track_date_only
                      ? formatShortDate(object.rescheduled_date.slice(0, 10), locale)
                      : formatDateTime(object.rescheduled_date, locale),
                  })}
                </span>
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                  onClick={() =>
                    reschedule.mutate({ choreId: object.id, dateValue: null, userId: null })
                  }
                  disabled={!online || reschedule.isPending}
                  title={!online ? tCommon("offline") : undefined}
                >
                  {t("resetReschedule")}
                </button>
              </p>
            )}
            {object?.consume_product_on_execution === true && object.product_id !== null && (
              <p>
                {t("consumeProductLabel")}: {productName(object.product_id) ?? `#${object.product_id}`} ×{object.product_amount ?? 1}
              </p>
            )}
            {object?.description !== null && object !== null && <RichText value={object.description} className="pt-1" />}
          </div>

          {object !== null && <UserfieldFacts entityKey="chores" values={object.userfields} />}

          <div className="space-y-2 rounded-lg border border-dashed p-3">
            {customMode ? (
              <>
                <Label htmlFor="chore-custom-time">{t("trackDialogWhen")}</Label>
                <Input
                  id="chore-custom-time"
                  type="datetime-local"
                  value={customTime}
                  onChange={(event) => setCustomTime(event.target.value)}
                />
              </>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={() => submit(false)} disabled={execute.isPending}>
                <Check className="size-4" aria-hidden />
                {customMode ? tCommon("done") : t("markDone")}
              </Button>
              {object !== null && object.period_type !== "manually" && (
                <Button size="sm" variant="outline" onClick={() => submit(true)} disabled={execute.isPending}>
                  <SkipForward className="size-4" aria-hidden />
                  {t("skipChore")}
                </Button>
              )}
              {!customMode && (
                <Button size="sm" variant="ghost" onClick={() => setCustomMode(true)}>
                  {t("trackDialogCustom")}
                </Button>
              )}
            </div>
          </div>

          <section className="space-y-2" aria-label={t("journalTitle")}>
            <h3 className="text-sm font-semibold">{t("journalTitle")}</h3>
            {logLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ) : (log ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("journalEmpty")}</p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-lg border bg-background/60">
                {(log ?? []).map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="tabular-nums">{formatDateTime(entry.tracked_time, locale)}</p>
                      <p className="text-xs text-muted-foreground">
                        {userName(entry.done_by_user_id)}
                        {entry.skipped ? ` · ${t("skippedEntry")}` : ""}
                        {entry.undone ? ` · ${t("undoneEntry")}` : ""}
                      </p>
                    </div>
                    {!entry.undone && entry.id > 0 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                        onClick={() => undoExecution.mutate(entry.id)}
                        disabled={!online || undoExecution.isPending}
                        aria-label={t("undoExecution")}
                        title={!online ? tCommon("offline") : undefined}
                      >
                        <Undo2 className="size-4" aria-hidden />
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
            <p className="min-w-0 flex-1 self-center text-xs text-muted-foreground">
              {detail !== undefined && detail.last_done_by !== null
                ? `${t("doneByLast")}: ${detail.last_done_by.display_name ?? detail.last_done_by.username}`
                : ""}
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {object !== null && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setRescheduleOpen(true)}
                  disabled={!online}
                  title={!online ? tCommon("offline") : t("rescheduleLabel")}
                >
                  <CalendarOff className="size-4" aria-hidden />
                  {t("rescheduleLabel")}
                </Button>
              )}
              {object !== null && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => setMergeOpen(true)}
                  disabled={!online || otherChores.length === 0}
                  title={!online ? tCommon("offline") : t("mergeLabel")}
                >
                  <GitMerge className="size-4" aria-hidden />
                  {t("mergeLabel")}
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => onEdit(object)}>
                {tCommon("edit")}
              </Button>
            </div>
          </div>

          {rescheduleOpen && object !== null && (
            <RescheduleChoreDialog
              chore={object}
              nextExecution={chore.next_estimated_execution_time}
              onClose={() => setRescheduleOpen(false)}
            />
          )}
          {mergeOpen && object !== null && (
            <MergeChoresDialog keep={object} others={otherChores} onClose={() => setMergeOpen(false)} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

