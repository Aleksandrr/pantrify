"use client";

import { Check, ChevronRight, Plus, Search, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ChoreDetailDialog } from "./chore-detail-dialog";
import { ChoreFormDialog } from "./household-dialogs";
import { PeriodLabel, RescheduledBadge, ScheduleBadge, UserChip } from "./household-ui";
import { useChoreObjects, useChoresCurrent, useDeleteChore, useExecuteChore } from "./use-household";
import { ChoreActions } from "./chore-actions";
import {
  type ChoreFilter,
  choreCounts,
  filterChores,
  scheduleStatus,
  sortChores,
} from "./household-logic";
import type { ChoreCurrent, ChoreObject } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
import { formatDateTime } from "@/lib/format";
import { settingNumber, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { downloadXlsx } from "@/lib/xlsx";
import { QrBatchDialog, QrBulkButton, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";
import { useBuildQrPayload } from "@/components/qr/use-qr-payload";
import { ListDisplayMenu, ListPagination, useListPrefs, usePagedItems } from "@/components/list/list-prefs";
import { ListView, useColumnFilters, type ListColumn } from "@/components/list/list-views";
import { useListSort } from "@/components/list/list-sorting";
import { BulkActionBar, useListSelection } from "@/components/list/list-selection";
import { StatusChips } from "@/components/list/status-chips";
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

/** Chores tab: urgent-first overview with one-tap tracking (plans/005);
 *  three display layouts + pagination since iteration #11. */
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
  const tList = useTranslations("list");
  const locale = useLocale();
  const { data: chores, isLoading, isError, error, refetch } = useChoresCurrent();
  const { data: choreObjects } = useChoreObjects();
  const execute = useExecuteChore();
  const remove = useDeleteChore();
  const { can } = usePermissions();
  const { data: userSettings } = useUserSettings();
  const dueSoonDays = Math.max(0, settingNumber(userSettings, "chores_due_soon_days", 5));

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ChoreFilter>("all");
  const [detail, setDetail] = useState<ChoreCurrent | null>(null);
  const [formTarget, setFormTarget] = useState<ChoreObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);

  const prefs = useListPrefs("chores");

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
  // Base order stays «by next execution» (overdue first) — the header clicks
  // (iteration #37) override it per column.
  const visible = useMemo(() => {
    const filtered = filterChores(chores ?? [], filter, now, dueSoonDays);
    const searched =
      needle.length === 0 ? filtered : filtered.filter((row) => row.chore_name.toLowerCase().includes(needle));
    return sortChores(searched, "byNext", now, dueSoonDays);
  }, [chores, filter, needle, now, dueSoonDays]);

  const counts = choreCounts(chores ?? [], now, dueSoonDays);
  const soonCount = (chores ?? []).filter(
    (row) => scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays) === "dueSoon",
  ).length;
  const noScheduleCount = (chores ?? []).filter((row) => row.next_estimated_execution_time === null).length;

  const onExecute = (row: ChoreCurrent): void => {
    void execute.mutateAsync({ choreId: row.chore_id, choreName: row.chore_name });
  };

  const canTrack = can("CHORE_TRACK_EXECUTION");
  const canEdit = can("MASTER_DATA_EDIT");

  const columns: ListColumn<ChoreCurrent>[] = [
    {
      header: t("colName"),
      filterText: (row) => row.chore_name,
      sortValue: (row) => row.chore_name,
      cell: (row) => (
        <button
          type="button"
          onClick={() => setDetail(row)}
          className="flex items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          <span className="max-w-56 truncate">{row.chore_name}</span>
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </button>
      ),
    },
    {
      header: t("scheduleLabel"),
      cell: (row) => {
        const object = objectById.get(row.chore_id) ?? null;
        return object !== null ? <PeriodLabel chore={object} /> : <span className="text-muted-foreground">—</span>;
      },
      hiddenOnMobile: true,
    },
    {
      header: t("colNext"),
      // Date column (iteration #36): the funnel offers day/range presets —
      // «что нужно сделать на этой неделе». datetime → date part; null
      // («без расписания») filters as «без даты».
      filterDate: (row) => (row.next_estimated_execution_time !== null ? row.next_estimated_execution_time.slice(0, 10) : null),
      sortValue: (row) => (row.next_estimated_execution_time !== null ? row.next_estimated_execution_time.slice(0, 10) : null),
      cell: (row) => (
        <ScheduleBadge status={scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays)} time={row.next_estimated_execution_time} />
      ),
    },
    {
      header: t("assigneeLabel"),
      filterText: (row) =>
        row.next_execution_assigned_user !== null
          ? (row.next_execution_assigned_user.display_name ?? row.next_execution_assigned_user.username)
          : "",
      sortValue: (row) =>
        row.next_execution_assigned_user !== null
          ? (row.next_execution_assigned_user.display_name ?? row.next_execution_assigned_user.username)
          : "",
      cell: (row) =>
        row.next_execution_assigned_user !== null ? (
          <UserChip name={row.next_execution_assigned_user.display_name ?? row.next_execution_assigned_user.username} />
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      hiddenOnMobile: true,
    },
    {
      header: "",
      className: "w-24",
      cell: (row) => {
        const object = objectById.get(row.chore_id) ?? null;
        return (
          <ChoreActions
            row={row}
            object={object}
            onExecute={onExecute}
            onEdit={() => setFormTarget(object)}
            onDelete={() => setDeleteTarget({ id: row.chore_id, name: row.chore_name })}
            canTrack={canTrack}
            canEdit={canEdit}
          />
        );
      },
    },
  ];

  // Column filters (iteration #23) + click-to-sort (iteration #37) — after
  // `columns`, before pagination. (Before the early isError return: hooks
  // must run on every render.)
  const { filtered, filters } = useColumnFilters(visible, columns);
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(filtered, columns);
  const paged = usePagedItems(sorted, prefs.pageSize, `${search}|${filter}|${JSON.stringify(filters.values)}|${sortKey}`);

  // Selection lives AFTER the column filters so its resetKey covers them
  // (iteration #25): hiding rows via a filter drops the selection instead of
  // keeping it invisibly — same behavior as the stock table.
  const selection = useListSelection<ChoreCurrent>(
    (row) => row.chore_id,
    `${search}|${filter}|${sort}|${JSON.stringify(filters.values)}`,
  );

  // Bulk actions over the checked rows (iteration #12).
  const bulkTrack = (): void => {
    for (const row of visible) {
      if (selection.isSelected(row)) {
        void execute.mutateAsync({ choreId: row.chore_id, choreName: row.chore_name });
      }
    }
    selection.clear();
  };
  const bulkDeleteIds = visible.filter((row) => selection.isSelected(row)).map((row) => ({ id: row.chore_id, name: row.chore_name }));

  // Batch QR labels (#50): the checked rows as printable labels.
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      visible
        .filter((row) => selection.isSelected(row))
        .map((row) => ({
          key: row.chore_id,
          title: row.chore_name,
          subtitle: t("tabChores"),
          payload: qrPayload({ kind: "chore", id: row.chore_id }),
        })),
    [visible, selection, t, qrPayload],
  );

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-2">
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
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
        {canEdit && (
          <Button size="sm" onClick={() => setFormTarget(null)}>
            <Plus className="size-4" aria-hidden />
            {t("addChore")}
          </Button>
        )}
      </div>

      <StatusChips
        label={t("filterStatusLabel")}
        value={filter}
        onChange={(value) => setFilter(value as ChoreFilter)}
        chips={[
          { value: "all", label: t("filterAll"), count: counts.total },
          { value: "overdue", label: t("filterOverdue"), count: counts.overdue },
          { value: "today", label: t("filterToday"), count: counts.dueToday },
          { value: "soon", label: t("filterSoon"), count: soonCount },
          { value: "noSchedule", label: t("filterNoSchedule"), count: noScheduleCount },
        ]}
      />

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          const rows = visible.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: t("title"),
                rows: [
                  [t("colName"), t("colNext"), t("assigneeLabel")],
                  ...rows.map((row) => [
                    row.chore_name,
                    row.next_estimated_execution_time ?? "",
                    row.next_execution_assigned_user !== null
                      ? (row.next_execution_assigned_user.display_name ?? row.next_execution_assigned_user.username)
                      : "",
                  ]),
                ],
              },
            ],
            `${t("title")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canTrack && (
          <Button type="button" size="sm" disabled={execute.isPending} onClick={bulkTrack}>
            <Check className="size-4" aria-hidden />
            {tList("bulkTrack")}
          </Button>
        )}
        <QrBulkButton count={selection.count} onClick={() => setQrBatch(true)} />
        {canEdit && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-destructive hover:text-destructive"
            disabled={remove.isPending || selection.count === 0}
            onClick={() => setBulkDelete(true)}
          >
            <Trash2 className="size-4" aria-hidden />
            {tList("bulkDelete")}
          </Button>
        )}
      </BulkActionBar>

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
        <div className="space-y-3">
          <ListView
            mode={prefs.mode}
            items={paged.pageItems}
            columns={columns}
            columnFilters={filters}
            sort={sort}
            onSortToggle={toggleSort}
            keyOf={(row) => row.chore_id}
            ariaLabel={t("title")}
            selectionAdapter={{
              selection,
              pageItems: paged.pageItems,
              rowLabel: (row) => row.chore_name,
              selectAllLabel: tList("selectAll"),
            }}
            renderCard={(row) => {
              const object = objectById.get(row.chore_id) ?? null;
              const status = scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays);
              return (
                <>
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
                  <ChoreActions
                    row={row}
                    object={object}
                    onExecute={onExecute}
                    onEdit={() => setFormTarget(object)}
                    onDelete={() => setDeleteTarget({ id: row.chore_id, name: row.chore_name })}
                    canTrack={canTrack}
                    canEdit={canEdit}
                  />
                </>
              );
            }}
            renderCompact={(row) => {
              const object = objectById.get(row.chore_id) ?? null;
              return (
                <>
                  <button
                    type="button"
                    onClick={() => setDetail(row)}
                    className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    {row.chore_name}
                    {row.is_rescheduled && object?.rescheduled_date !== null && object !== null && (
                      <span className="ml-2 text-xs text-muted-foreground">{t("rescheduledBadge")}</span>
                    )}
                  </button>
                  <ScheduleBadge status={scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays)} time={row.next_estimated_execution_time} />
                  <ChoreActions
                    row={row}
                    object={object}
                    onExecute={onExecute}
                    onEdit={() => setFormTarget(object)}
                    onDelete={() => setDeleteTarget({ id: row.chore_id, name: row.chore_name })}
                    canTrack={canTrack}
                    canEdit={canEdit}
                  />
                </>
              );
            }}
          />
          <ListPagination
            page={paged.page}
            pageCount={paged.pageCount}
            total={paged.total}
            from={paged.from}
            to={paged.to}
            onPage={paged.setPage}
            pageSize={prefs.pageSize}
            onPageSizeChange={prefs.setPageSize}
          />
        </div>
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
      {qrBatch && qrBatchItems.length > 0 && (
        <QrBatchDialog items={qrBatchItems} onClose={() => setQrBatch(false)} />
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
      {bulkDelete && bulkDeleteIds.length > 0 && (
        <DeleteConfirmDialog
          name={bulkDeleteIds.map((row) => row.name).join(", ")}
          busy={remove.isPending}
          onConfirm={() => {
            for (const row of bulkDeleteIds) {
              remove.mutate(row.id);
            }
            selection.clear();
            setBulkDelete(false);
          }}
          onClose={() => setBulkDelete(false)}
        />
      )}
    </div>
  );
}
