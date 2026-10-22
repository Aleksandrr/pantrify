"use client";

import { useTranslations } from "next-intl";
import {
  type CalendarEvent,
  type CalendarEventTarget,
  type CalendarSource,
  isSameMonth,
} from "./calendar-logic";
import { EventPill, MAX_PILLS } from "./calendar-shared";
import { cn } from "@/lib/utils";

/** Month view: hairline Monday-first grid (desktop) + compact dot grid
 *  (mobile) — extracted from CalendarView (plans/026). */
export function MonthGrid({
  weeks,
  byDay,
  weekdays,
  anchor,
  todayIso,
  periodTitle,
  colors,
  dayLabel,
  onDayClick,
  onOpenEvent,
}: {
  weeks: string[][];
  byDay: Map<string, CalendarEvent[]>;
  weekdays: string[];
  anchor: Date;
  todayIso: string;
  periodTitle: string;
  colors: Record<CalendarSource, string>;
  dayLabel: (day: string) => string;
  onDayClick: (day: string) => void;
  onOpenEvent: (target: CalendarEventTarget) => void;
}) {
  const t = useTranslations("calendar");
  return (
    <>
      {/* Month: hairline grid (Monday-first), desktop. */}
      <div className="hidden md:block" role="grid" aria-label={periodTitle}>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border text-center text-[11px] font-medium text-muted-foreground">
          {weekdays.map((label) => (
            <p key={label} className="bg-muted/50 py-1.5 capitalize">
              {label}
            </p>
          ))}
        </div>
        <div className="mt-px grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-t-0 bg-border">
          {weeks.flat().map((day) => {
            const inMonth = isSameMonth(day, anchor.getFullYear(), anchor.getMonth());
            const dayEvents = byDay.get(day) ?? [];
            const isToday = day === todayIso;
            return (
              <div
                key={day}
                role="gridcell"
                aria-label={dayLabel(day)}
                onClick={() => onDayClick(day)}
                className={cn(
                  // Iteration #12: tighter cells so a 6-week month fits a
                  // 1080p viewport without extra scrolling.
                  "flex min-h-24 cursor-pointer flex-col gap-0.5 bg-background p-1 transition-colors hover:bg-muted/40 focus-within:bg-muted/40 xl:min-h-26",
                  !inMonth && "bg-muted/30",
                )}
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => onDayClick(day)}
                    className={cn(
                      "flex size-5 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                      isToday && "bg-primary text-primary-foreground",
                      !isToday && (inMonth ? "text-foreground hover:bg-muted" : "text-muted-foreground/70 hover:bg-muted/60"),
                    )}
                    aria-label={t("openDayCard", { day: dayLabel(day) })}
                  >
                    {Number(day.slice(8, 10))}
                  </button>
                  {dayEvents.length > MAX_PILLS && (
                    <span className="rounded px-1 text-[11px] font-medium text-muted-foreground">
                      +{dayEvents.length - MAX_PILLS}
                    </span>
                  )}
                </div>
                {dayEvents.slice(0, MAX_PILLS).map((event) => (
                  <EventPill key={event.id} event={event} color={colors[event.source]} onOpen={onOpenEvent} />
                ))}
              </div>
            );
          })}
        </div>
      </div>

      {/* Month: compact mobile grid with dots. */}
      <div className="md:hidden" role="grid" aria-label={periodTitle}>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border text-center text-[11px] font-medium text-muted-foreground">
          {weekdays.map((label) => (
            <p key={label} className="bg-muted/50 py-1.5 capitalize">
              {label.slice(0, 2)}
            </p>
          ))}
        </div>
        <div className="mt-px grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-t-0 bg-border">
          {weeks.flat().map((day) => {
            const inMonth = isSameMonth(day, anchor.getFullYear(), anchor.getMonth());
            const dayEvents = byDay.get(day) ?? [];
            const isToday = day === todayIso;
            const dots = dayEvents.slice(0, 3).map((event) => colors[event.source]);
            // E1 (plans/016): more than three events fold into a «+N» hint
            // instead of overflowing the cell.
            const moreCount = dayEvents.length - dots.length;
            return (
              <button
                key={day}
                type="button"
                onClick={() => onDayClick(day)}
                aria-label={t("openDayCard", { day: dayLabel(day) })}
                className={cn(
                  "flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 bg-background py-1.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-muted/60",
                  !inMonth && "bg-muted/30",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    isToday && "bg-primary text-primary-foreground",
                    !isToday && (inMonth ? "text-foreground" : "text-muted-foreground/70"),
                  )}
                >
                  {Number(day.slice(8, 10))}
                </span>
                <span className="flex h-3 items-center gap-0.5" aria-hidden>
                  {dots.map((dot, index) => (
                    <span key={index} className="size-1.5 rounded-full" style={{ backgroundColor: dot }} />
                  ))}
                  {moreCount > 0 && (
                    <span className="text-[9px] font-semibold leading-none text-muted-foreground">
                      +{moreCount}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Week view: one column per weekday with the day's events. */
export function WeekGrid({
  week,
  byDay,
  weekdaysLong,
  todayIso,
  colors,
  dayLabel,
  onDayClick,
  onOpenEvent,
}: {
  week: string[];
  byDay: Map<string, CalendarEvent[]>;
  weekdaysLong: string[];
  todayIso: string;
  colors: Record<CalendarSource, string>;
  dayLabel: (day: string) => string;
  onDayClick: (day: string) => void;
  onOpenEvent: (target: CalendarEventTarget) => void;
}) {
  const t = useTranslations("calendar");
  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-160 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-7">
        {week.map((day, index) => {
          const dayEvents = byDay.get(day) ?? [];
          const isToday = day === todayIso;
          return (
            <div key={day} className={cn("flex min-h-64 flex-col bg-background", index >= 5 && "bg-muted/20")}>
              <button
                type="button"
                onClick={() => onDayClick(day)}
                aria-label={t("openDayCard", { day: dayLabel(day) })}
                className={cn(
                  "flex items-center justify-between gap-2 border-b bg-muted/50 px-2 py-1.5 text-left text-xs font-medium transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
                  isToday && "bg-primary/10",
                )}
              >
                <span className="capitalize">{weekdaysLong[index]}</span>
                <span
                  className={cn(
                    "flex size-5 items-center justify-center rounded-full tabular-nums",
                    isToday ? "bg-primary text-primary-foreground" : "text-muted-foreground",
                  )}
                >
                  {Number(day.slice(8, 10))}
                </span>
              </button>
              <div className="flex flex-1 flex-col gap-0.5 p-1">
                {dayEvents.length === 0 ? (
                  <p className="pt-2 text-center text-[11px] text-muted-foreground/60">—</p>
                ) : (
                  dayEvents.map((event) => (
                    <EventPill key={event.id} event={event} color={colors[event.source]} onOpen={onOpenEvent} tall />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
