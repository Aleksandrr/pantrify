"use client";

import { useLocale, useTranslations } from "next-intl";
import { Copy, Link2 } from "lucide-react";
import {
  type CalendarEvent,
  type CalendarEventTarget,
  type CalendarSource,
  isSameMonth,
} from "./calendar-logic";
import { DayTaskForm, EventPill, localDayDate } from "./calendar-shared";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Day view: the agenda for one date + quick task creation. */
export function DayAgenda({
  anchorIso,
  periodTitle,
  byDay,
  colors,
  canCreateTask,
  onOpenEvent,
}: {
  anchorIso: string;
  periodTitle: string;
  byDay: Map<string, CalendarEvent[]>;
  colors: Record<CalendarSource, string>;
  canCreateTask: boolean;
  onOpenEvent: (target: CalendarEventTarget) => void;
}) {
  const t = useTranslations("calendar");
  return (
    <div className="space-y-4 rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold capitalize">{periodTitle}</p>
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("daySchedule")}</p>
      </div>
      {(byDay.get(anchorIso) ?? []).length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
          {t("dayEmpty")}
        </p>
      ) : (
        <ul className="space-y-1">
          {(byDay.get(anchorIso) ?? []).map((event) => (
            <li key={event.id} className="rounded-lg transition-colors hover:bg-muted/50">
              <EventPill event={event} color={colors[event.source]} onOpen={onOpenEvent} tall />
            </li>
          ))}
        </ul>
      )}
      {canCreateTask && (
        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("dayNewTask")}</p>
          <DayTaskForm day={anchorIso} />
          <p className="text-xs text-muted-foreground">{t("dayCreateHint")}</p>
        </div>
      )}
    </div>
  );
}

/** List view: the anchor month as a chronological agenda. */
export function ListAgenda({
  byDay,
  anchor,
  colors,
  dayLabel,
  onDayClick,
  onOpenEvent,
}: {
  byDay: Map<string, CalendarEvent[]>;
  anchor: Date;
  colors: Record<CalendarSource, string>;
  dayLabel: (day: string) => string;
  onDayClick: (day: string) => void;
  onOpenEvent: (target: CalendarEventTarget) => void;
}) {
  const t = useTranslations("calendar");
  const locale = useLocale();
  return (
    <div className="space-y-4">
      {(() => {
        const days = [...byDay.entries()]
          .filter(([day]) => isSameMonth(day, anchor.getFullYear(), anchor.getMonth()))
          .sort(([a], [b]) => a.localeCompare(b));
        if (days.length === 0) {
          return (
            <p className="rounded-xl border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">
              {t("dayEmpty")}
            </p>
          );
        }
        return days.map(([day, dayEvents]) => (
          <section key={day} className="overflow-hidden rounded-xl border bg-card" aria-label={dayLabel(day)}>
            <button
              type="button"
              onClick={() => onDayClick(day)}
              aria-label={t("openDayCard", { day: dayLabel(day) })}
              className="flex w-full items-center justify-between gap-2 border-b bg-muted/50 px-3.5 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <span className="text-sm font-semibold capitalize">
                {localDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                {dayEvents.length}
              </span>
            </button>
            <ul className="space-y-1 p-2">
              {dayEvents.map((event) => (
                <li key={event.id} className="rounded-lg transition-colors hover:bg-muted/50">
                  <EventPill event={event} color={colors[event.source]} onOpen={onOpenEvent} tall />
                </li>
              ))}
            </ul>
          </section>
        ));
      })()}
    </div>
  );
}

/** iCal sharing dialog: read-only URL + copy button. */
export function CalendarShareDialog({
  shareUrl,
  copied,
  onCopy,
  onClose,
}: {
  shareUrl: string;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
}) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Link2 className="size-5 text-primary" aria-hidden />
            {t("shareTitle")}
          </DialogTitle>
        </DialogHeader>
        <Input readOnly value={shareUrl} aria-label={t("shareTitle")} onFocus={(event) => event.currentTarget.select()} />
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {tCommon("close")}
          </Button>
          <Button onClick={onCopy}>
            <Copy className="size-4" aria-hidden />
            {copied ? t("copied") : t("copy")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
