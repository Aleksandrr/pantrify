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
import { DeleteConfirmDialog } from "@/modules/master-data/master-data-dialogs";
import { StatCard } from "@/modules/stock/stock-ui";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, CalendarClock } from "lucide-react";

/** Batteries tab: urgency-first overview with one-tap charging (plans/005). */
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
  const { data: batteries, isLoading, isError, error, refetch } = useBatteriesCurrent();
  const charge = useChargeBattery();
  const remove = useDeleteBattery();

  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<BatteryCurrent | null>(null);
  const [formTarget, setFormTarget] = useState<BatteryObject | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<{ id: number; name: string } | null>(null);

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
    const rows = sortBatteries(batteries ?? [], now);
    return needle.length === 0 ? rows : rows.filter((row) => row.battery.name.toLowerCase().includes(needle));
  }, [batteries, needle, now]);

  const counts = batteryCounts(batteries ?? [], now);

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

  const onCharge = (row: BatteryCurrent): void => {
    void charge.mutateAsync({ batteryId: row.battery_id, batteryName: row.battery.name });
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
          <StatCard
            label={t("batteriesTotal", { count: counts.total })}
            value={String(counts.total)}
            icon={BatteryCharging}
          />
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
            placeholder={t("searchBattery")}
            className="pl-9"
            aria-label={t("searchBattery")}
            type="search"
          />
        </div>
        <Button size="sm" onClick={() => setFormTarget(null)}>
          <Plus className="size-4" aria-hidden />
          {t("addBattery")}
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
          <p className="text-sm font-medium">
            {batteries === undefined || batteries.length === 0 ? t("emptyBatteries") : tCommon("empty")}
          </p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {visible.map((row) => {
            const status = scheduleStatus(row.next_estimated_charge_time, now);
            return (
              <li
                key={row.battery_id}
                className="group flex items-center gap-3 px-3.5 py-3 transition-colors hover:bg-muted/30"
              >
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
                    <ScheduleBadge status={status} time={row.next_estimated_charge_time} />
                    {row.battery.used_in !== null && row.battery.used_in.length > 0 && (
                      <span className="hidden truncate sm:inline">· {row.battery.used_in}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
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
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setFormTarget(row.battery)}
                    aria-label={`${tCommon("edit")} — ${row.battery.name}`}
                  >
                    <Pencil className="size-4" aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-destructive md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:focus-visible:opacity-100"
                    onClick={() => setDeleteTarget({ id: row.battery_id, name: row.battery.name })}
                    aria-label={`${tCommon("remove")} — ${row.battery.name}`}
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
