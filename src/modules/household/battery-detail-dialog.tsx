"use client";

import { Undo2, Zap } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ScheduleBadge, UserfieldFacts } from "./household-ui";
import { scheduleStatus } from "./household-logic";
import { useBatteryChargeCycles, useBatteryDetail, useBatteryObjects, useChargeBattery, useUndoBatteryChargeCycle } from "./use-household";
import { RichText } from "./rich-text";
import type { BatteryCurrent, BatteryObject } from "@/lib/grocy/schemas/household";
import { formatDateTime } from "@/lib/format";
import { useOnlineStatus } from "@/lib/hooks/use-online-status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

/** Battery details: charge facts, charging with custom time, cycle journal + undo. */
export function BatteryDetailDialog({
  battery,
  onClose,
  onEdit,
}: {
  battery: BatteryCurrent;
  onClose: () => void;
  onEdit: (battery: BatteryObject | null) => void;
}) {
  const t = useTranslations("household");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const online = useOnlineStatus();
  const { data: detail, isLoading: detailLoading } = useBatteryDetail(battery.battery_id);
  const { data: cycles, isLoading: cyclesLoading } = useBatteryChargeCycles(battery.battery_id);
  const { data: batteryObjects } = useBatteryObjects();
  const batteryRow = useMemo(
    () => (batteryObjects ?? []).find((row) => row.id === battery.battery_id) ?? null,
    [batteryObjects, battery.battery_id],
  );
  const charge = useChargeBattery();
  const undoCycle = useUndoBatteryChargeCycle();

  const [customMode, setCustomMode] = useState(false);
  const [customTime, setCustomTime] = useState("");

  const status = scheduleStatus(battery.next_estimated_charge_time, new Date());

  const submit = (): void => {
    const trackedTime =
      customMode && customTime.length >= 16 ? customTime.replace("T", " ").padEnd(19, ":00").slice(0, 19) : undefined;
    void charge.mutateAsync({ batteryId: battery.battery_id, batteryName: battery.battery.name, trackedTime });
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 pr-6">
            <span className="min-w-0 truncate">{battery.battery.name}</span>
            <ScheduleBadge status={status} time={battery.next_estimated_charge_time} />
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5 text-sm text-muted-foreground">
            <p>
              {battery.last_tracked_time !== null
                ? t("lastCharged", { when: formatDateTime(battery.last_tracked_time, locale) })
                : t("neverCharged")}
            </p>
            {battery.battery.charge_interval_days > 0 ? (
              <p>
                {t("chargeIntervalLabel")}: {battery.battery.charge_interval_days}
              </p>
            ) : (
              <p>{t("chargeIntervalNone")}</p>
            )}
            {battery.battery.used_in !== null && battery.battery.used_in.length > 0 && (
              <p>
                {t("usedIn")}: <span className="text-foreground">{battery.battery.used_in}</span>
              </p>
            )}
            <RichText value={battery.battery.description} className="pt-1" />
          </div>

          {batteryRow !== null && <UserfieldFacts entityKey="batteries" values={batteryRow.userfields} />}

          <div className="space-y-2 rounded-lg border border-dashed p-3">
            {customMode ? (
              <>
                <Label htmlFor="battery-custom-time">{t("trackDialogWhen")}</Label>
                <Input
                  id="battery-custom-time"
                  type="datetime-local"
                  value={customTime}
                  onChange={(event) => setCustomTime(event.target.value)}
                />
              </>
            ) : null}
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm" onClick={submit} disabled={charge.isPending}>
                <Zap className="size-4" aria-hidden />
                {customMode ? tCommon("done") : t("chargeNow")}
              </Button>
              {!customMode && (
                <Button size="sm" variant="ghost" onClick={() => setCustomMode(true)}>
                  {t("trackDialogCustom")}
                </Button>
              )}
            </div>
          </div>

          <section className="space-y-2" aria-label={t("chargeLogTitle")}>
            <h3 className="text-sm font-semibold">{t("chargeLogTitle")}</h3>
            {cyclesLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
            ) : (cycles ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("journalEmpty")}</p>
            ) : (
              <ul className="divide-y overflow-hidden rounded-lg border bg-background/60">
                {(cycles ?? []).map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="tabular-nums">{formatDateTime(entry.tracked_time, locale)}</p>
                      {entry.undone && <p className="text-xs text-muted-foreground">{t("undoneEntry")}</p>}
                    </div>
                    {!entry.undone && entry.id > 0 && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-8 rounded-lg text-muted-foreground hover:text-foreground"
                        onClick={() => undoCycle.mutate(entry.id)}
                        disabled={!online || undoCycle.isPending}
                        aria-label={t("undoCharge")}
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

          <div className="flex justify-between gap-2 border-t pt-3">
            <p className="self-center text-xs text-muted-foreground">
              {detailLoading
                ? ""
                : detail !== undefined
                  ? t("cyclesCount", { count: detail.charge_cycles_count })
                  : ""}
            </p>
            <Button size="sm" variant="outline" onClick={() => onEdit(battery.battery)}>
              {tCommon("edit")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
