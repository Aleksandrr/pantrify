"use client";

import { BatteryCharging, Pencil, Plus, Search, Trash2, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { BatteryFormDialog } from "./household-dialogs";
import { BatteryDetailDialog } from "./battery-detail-dialog";
import { ScheduleBadge } from "./household-ui";
import { useBatteriesCurrent, useChargeBattery, useDeleteBattery } from "./use-household";
import { batteryCounts, scheduleStatus, sortBatteries } from "./household-logic";
import type { BatteryCurrent, BatteryObject } from "@/lib/grocy/schemas/household";
import { translateGrocyError } from "@/lib/grocy/errors";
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
import { cn } from "@/lib/utils";

/** Batteries tab: urgency-first overview with one-tap charging (plans/005);
 *  three display layouts + pagination since iteration #11. */
export function BatteriesTab({
  focusBatteryId = null,
  onFocusHandled,
}: {
  /** Open this battery's detail dialog once data arrives (calendar navigation). */
  focusBatteryId?: number | null;
  onFocusHandled?: () => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const tList = useTranslations("list");
  const { data: batteries, isLoading, isError, error, refetch } = useBatteriesCurrent();
  const charge = useChargeBattery();
  const remove = useDeleteBattery();
  const { can } = usePermissions();
  const { data: userSettings } = useUserSettings();
  const dueSoonDays = Math.max(0, settingNumber(userSettings, "batteries_due_soon_days", 5));

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "overdue" | "today" | "soon" | "ok">("all");
  const [detail, setDetail] = useState<BatteryCurrent | null>(null);
  const [formTarget, setFormTarget] = useState<BatteryObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);
  const [bulkDelete, setBulkDelete] = useState(false);
  const [qrBatch, setQrBatch] = useState(false);

  const prefs = useListPrefs("batteries");
  const canCharge = can("BATTERIES_TRACK_CHARGE_CYCLE");
  const canEdit = can("MASTER_DATA_EDIT");

  // Calendar deep link: derived from the row list (see ChoresTab).
  const focusRow =
    focusBatteryId !== null ? (batteries ?? []).find((row) => row.battery_id === focusBatteryId) ?? null : null;
  const activeDetail = detail ?? focusRow;
  const dismissFocus = (): void => {
    if (focusRow !== null) onFocusHandled?.();
  };

  const now = useMemo(() => new Date(), []);
  const needle = search.trim().toLowerCase();
  const visible = useMemo(() => {
    const rows = sortBatteries(batteries ?? [], now, dueSoonDays);
    const searched = needle.length === 0 ? rows : rows.filter((row) => row.battery.name.toLowerCase().includes(needle));
    if (statusFilter === "all") return searched;
    return searched.filter((row) => {
      const status = scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays);
      if (statusFilter === "ok") return status !== "overdue" && status !== "dueToday" && status !== "dueSoon";
      if (statusFilter === "overdue") return status === "overdue";
      if (statusFilter === "today") return status === "dueToday";
      return status === "dueSoon";
    });
  }, [batteries, needle, now, dueSoonDays, statusFilter]);

  const counts = batteryCounts(batteries ?? [], now, dueSoonDays);
  const soonCount = (batteries ?? []).filter(
    (row) => scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays) === "dueSoon",
  ).length;

  const onCharge = (row: BatteryCurrent): void => {
    void charge.mutateAsync({ batteryId: row.battery_id, batteryName: row.battery.name });
  };

  // Column filters (iteration #23): name/used-in inputs under the headers.
  // Iteration #37: the headers sort on click (Следующая зарядка — a date
  // column, «без расписания» sinks to the end).
  const batteryColumns: ListColumn<BatteryCurrent>[] = [
    {
      header: t("colName"),
      filterText: (row) => row.battery.name,
      sortValue: (row) => row.battery.name,
      cell: (row) => (
        <button
          type="button"
          onClick={() => setDetail(row)}
          className="max-w-56 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {row.battery.name}
        </button>
      ),
    },
    {
      header: t("colNext"),
      sortValue: (row) => (row.next_estimated_charge_time !== null ? row.next_estimated_charge_time.slice(0, 10) : null),
      cell: (row) => (
        <ScheduleBadge
          status={scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays)}
          time={row.next_estimated_charge_time}
        />
      ),
    },
    {
      header: t("usedIn"),
      filterText: (row) => row.battery.used_in ?? "",
      sortValue: (row) => row.battery.used_in ?? "",
      cell: (row) =>
        row.battery.used_in !== null && row.battery.used_in.length > 0 ? (
          <span className="text-muted-foreground">{row.battery.used_in}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
      hiddenOnMobile: true,
    },
    {
      header: "",
      className: "w-24",
      cell: (row) => (
        <BatteryActions
          row={row}
          onCharge={onCharge}
          onEdit={() => setFormTarget(row.battery)}
          onDelete={() => setDeleteTarget({ id: row.battery_id, name: row.battery.name })}
          canCharge={canCharge}
          canEdit={canEdit}
        />
      ),
    },
  ];
  const { filtered, filters: batteryColumnFilters } = useColumnFilters(visible, batteryColumns);
  const { sorted, sort, toggle: toggleSort, sortKey } = useListSort(filtered, batteryColumns);
  const paged = usePagedItems(
    sorted,
    prefs.pageSize,
    `${search}|${statusFilter}|${JSON.stringify(batteryColumnFilters.values)}|${sortKey}`,
  );

  // Selection lives AFTER the column filters so its resetKey covers them
  // (iteration #25) — same behavior as the stock table.
  const selection = useListSelection<BatteryCurrent>(
    (row) => row.battery_id,
    `${search}|${statusFilter}|${JSON.stringify(batteryColumnFilters.values)}`,
  );

  // Batch QR labels (#50): the checked rows as printable labels. Declared
  // BEFORE the early isError return — hooks must run on every render.
  const qrPayload = useBuildQrPayload();
  const qrBatchItems: QrBatchLabel[] = useMemo(
    () =>
      visible
        .filter((row) => selection.isSelected(row))
        .map((row) => ({
          key: row.battery_id,
          title: row.battery.name,
          subtitle: t("tabBatteries"),
          payload: qrPayload({ kind: "battery", id: row.battery_id }),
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

  // Bulk actions over the checked rows (iteration #12).
  const bulkCharge = (): void => {
    for (const row of visible) {
      if (selection.isSelected(row)) {
        void charge.mutateAsync({ batteryId: row.battery_id, batteryName: row.battery.name });
      }
    }
    selection.clear();
  };
  const bulkDeleteIds = visible
    .filter((row) => selection.isSelected(row))
    .map((row) => ({ id: row.battery_id, name: row.battery.name }));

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
            placeholder={t("searchBattery")}
            className="pl-9"
            aria-label={t("searchBattery")}
            type="search"
          />
        </div>
        <ListDisplayMenu mode={prefs.mode} onModeChange={prefs.setMode} />
        {canEdit && (
          <Button size="sm" onClick={() => setFormTarget(null)}>
            <Plus className="size-4" aria-hidden />
            {t("addBattery")}
          </Button>
        )}
      </div>

      <StatusChips
        label={t("filterStatusLabel")}
        value={statusFilter}
        onChange={(value) => setStatusFilter(value as typeof statusFilter)}
        chips={[
          { value: "all", label: t("batteryFilterAll"), count: counts.total },
          { value: "overdue", label: t("batteryFilterOverdue"), count: counts.overdue },
          { value: "today", label: t("batteryFilterToday"), count: counts.dueToday },
          { value: "soon", label: t("batteryFilterSoon"), count: soonCount },
        ]}
      />

      <BulkActionBar
        count={selection.count}
        onClear={selection.clear}
        onExport={() => {
          // Iteration #24: same selected-rows export as stock/chores/tasks.
          const rows = filtered.filter((row) => selection.isSelected(row));
          void downloadXlsx(
            [
              {
                name: t("tabBatteries"),
                rows: [
                  [t("colName"), t("colNext"), t("usedIn")],
                  ...rows.map((row) => [
                    row.battery.name,
                    row.next_estimated_charge_time ?? "",
                    row.battery.used_in ?? "",
                  ]),
                ],
              },
            ],
            `${t("tabBatteries")} ${new Date().toISOString().slice(0, 10)}`,
          );
        }}
      >
        {canCharge && (
          <Button type="button" size="sm" disabled={charge.isPending} onClick={bulkCharge}>
            <BatteryCharging className="size-4" aria-hidden />
            {tList("bulkCharge")}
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
          <p className="text-sm font-medium">
            {batteries === undefined || batteries.length === 0 ? t("emptyBatteries") : tCommon("empty")}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <ListView
            mode={prefs.mode}
            items={paged.pageItems}
            keyOf={(row) => row.battery_id}
            ariaLabel={t("title")}
            sort={sort}
            onSortToggle={toggleSort}
            selectionAdapter={{
              selection,
              pageItems: paged.pageItems,
              rowLabel: (row) => row.battery.name,
              selectAllLabel: tList("selectAll"),
            }}
            columns={batteryColumns}
            columnFilters={batteryColumnFilters}
            renderCard={(row) => (
              <>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => setDetail(row)}
                    className="flex w-full items-center gap-1 text-left text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="truncate">{row.battery.name}</span>
                    <span className="sr-only"> · {t("detailsBattery")}</span>
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <ScheduleBadge
                      status={scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays)}
                      time={row.next_estimated_charge_time}
                    />
                    {row.battery.used_in !== null && row.battery.used_in.length > 0 && (
                      <span className="hidden truncate sm:inline">· {row.battery.used_in}</span>
                    )}
                  </div>
                </div>
                <BatteryActions
                  row={row}
                  onCharge={onCharge}
                  onEdit={() => setFormTarget(row.battery)}
                  onDelete={() => setDeleteTarget({ id: row.battery_id, name: row.battery.name })}
                  canCharge={canCharge}
                  canEdit={canEdit}
                />
              </>
            )}
            renderCompact={(row) => (
              <>
                <button
                  type="button"
                  onClick={() => setDetail(row)}
                  className="min-w-0 flex-1 truncate text-left text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                >
                  {row.battery.name}
                </button>
                <ScheduleBadge
                  status={scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays)}
                  time={row.next_estimated_charge_time}
                />
                <BatteryActions
                  row={row}
                  onCharge={onCharge}
                  onEdit={() => setFormTarget(row.battery)}
                  onDelete={() => setDeleteTarget({ id: row.battery_id, name: row.battery.name })}
                  canCharge={canCharge}
                  canEdit={canEdit}
                />
              </>
            )}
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
        <BatteryDetailDialog
          battery={activeDetail}
          onClose={() => {
            setDetail(null);
            dismissFocus();
          }}
          onEdit={(battery) => {
            setDetail(null);
            dismissFocus();
            setFormTarget(battery);
          }}
        />
      )}
      {formTarget !== undefined && <BatteryFormDialog battery={formTarget} onClose={() => setFormTarget(undefined)} />}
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

/** Charge / edit / delete actions for one battery row (permission-gated). */
function BatteryActions({
  row,
  onCharge,
  onEdit,
  onDelete,
  canCharge,
  canEdit,
}: {
  row: BatteryCurrent;
  onCharge: (row: BatteryCurrent) => void;
  onEdit: () => void;
  onDelete: () => void;
  canCharge: boolean;
  canEdit: boolean;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const charge = useChargeBattery();
  return (
    <div className="flex shrink-0 items-center gap-1">
      {canCharge && (
        <Button
          size="sm"
          variant="outline"
          className="gap-1"
          onClick={() => onCharge(row)}
          disabled={charge.isPending}
          aria-label={`${t("chargeNow")} — ${row.battery.name}`}
        >
          <Zap className="size-4" aria-hidden />
          <span className="hidden sm:inline">{t("chargeNow")}</span>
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
          aria-label={`${tCommon("edit")} — ${row.battery.name}`}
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
          aria-label={`${tCommon("remove")} — ${row.battery.name}`}
        >
          <Trash2 className="size-4" aria-hidden />
        </Button>
      )}
    </div>
  );
}
