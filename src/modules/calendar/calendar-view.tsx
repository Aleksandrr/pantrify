"use client";

import {
  BatteryCharging,
  Brush,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Link2,
  ListTodo,
  Package,
  Plus,
  Utensils,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  type CalendarEvent,
  type CalendarEventTarget,
  type CalendarSource,
  CALENDAR_SOURCES,
  buildCalendarEvents,
  eventsByDay,
  isSameMonth,
  isoToday,
  monthMatrix,
  sourceCounts,
} from "./calendar-logic";
import { getCalendarIcal, getCalendarSharingLink } from "@/lib/grocy/endpoints/files";
import { translateGrocyError } from "@/lib/grocy/errors";
import { useStock, useProducts } from "@/modules/stock/use-stock";
import { useSaveTask, useTasks, useChoresCurrent, useChoreObjects, useBatteriesCurrent } from "@/modules/household/use-household";
import { useMealPlanEntries, useMealPlanSections, useRecipes } from "@/modules/recipes/use-recipes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Calendar view (plans/008 + iteration #10): standalone month aggregation of
 *  the five Grocy event sources. Clicking a day opens the day card — schedule
 *  plus quick task creation for that date. */

type SourceIcon = typeof Package;

const SOURCE_ICONS: Record<CalendarSource, SourceIcon> = {
  product: Package,
  task: ListTodo,
  chore: Brush,
  battery: BatteryCharging,
  mealplan: Utensils,
};

/** Hairline-grid dots; blue/violet fill the palette's hue gaps (design.md §11). */
const SOURCE_DOT: Record<CalendarSource, string> = {
  product: "bg-primary",
  task: "bg-[oklch(0.55_0.13_255)] dark:bg-[oklch(0.75_0.10_255)]",
  chore: "bg-warning",
  battery: "bg-success",
  mealplan: "bg-[oklch(0.55_0.13_300)] dark:bg-[oklch(0.75_0.10_300)]",
};

const SOURCE_LABEL: Record<CalendarSource, "sourceProduct" | "sourceTask" | "sourceChore" | "sourceBattery" | "sourceMealPlan"> = {
  product: "sourceProduct",
  task: "sourceTask",
  chore: "sourceChore",
  battery: "sourceBattery",
  mealplan: "sourceMealPlan",
};

/** Monday-first weekday initials/short names from a fixed ISO week. */
function weekdayLabels(locale: string): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const labels: string[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(2024, 0, day); // 2024-01-01 is a Monday.
    labels.push(formatter.format(date).replace(".", ""));
  }
  return labels;
}

function localDayDate(iso: string): Date {
  const parts = iso.split("-");
  return new Date(Number(parts[0] ?? 1970), Number(parts[1] ?? 1) - 1, Number(parts[2] ?? 1));
}

const MAX_PILLS = 3;

function EventPill({
  event,
  onOpen,
  tall,
}: {
  event: CalendarEvent;
  onOpen: (target: CalendarEventTarget) => void;
  tall?: boolean;
}) {
  const t = useTranslations("calendar");
  const Icon = SOURCE_ICONS[event.source];
  return (
    <button
      type="button"
      onClick={(event_) => {
        event_.stopPropagation();
        onOpen(event.target);
      }}
      className={cn(
        "flex w-full items-center gap-1 rounded-md px-1.5 text-left text-xs transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        tall ? "h-8" : "h-6",
      )}
      title={event.time !== null ? `${event.time} · ${event.title}` : event.title}
      aria-label={`${t(SOURCE_LABEL[event.source])}: ${event.title}`}
    >
      <span className={cn("size-1.5 shrink-0 rounded-full", SOURCE_DOT[event.source])} aria-hidden />
      {event.time !== null && <span className="shrink-0 tabular-nums text-muted-foreground">{event.time}</span>}
      <Icon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate">{event.title}</span>
    </button>
  );
}

/** Day card: the day's schedule plus a quick "create task for this day". */
function DayCard({
  day,
  events,
  onOpenEvent,
  onClose,
}: {
  day: string;
  events: readonly CalendarEvent[];
  onOpenEvent: (target: CalendarEventTarget) => void;
  onClose: () => void;
}) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const saveTask = useSaveTask();
  const [taskName, setTaskName] = useState("");

  const submit = (): void => {
    const name = taskName.trim();
    if (name.length === 0) return;
    setTaskName("");
    saveTask.mutate(
      {
        id: null,
        name,
        description: "",
        dueDate: day,
        categoryId: "none",
        assignedToUserId: "none",
        userfieldValues: null,
      },
      {
        onError: () => setTaskName(name),
      },
    );
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarDays className="size-5 text-primary" aria-hidden />
            {localDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("daySchedule")}</p>
          {events.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
              {t("dayEmpty")}
            </p>
          ) : (
            <ul className="space-y-1">
              {events.map((event) => (
                <li key={event.id} className="rounded-lg transition-colors hover:bg-muted/50">
                  <EventPill event={event} onOpen={(target) => { onClose(); onOpenEvent(target); }} tall />
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-2 border-t pt-3">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("dayNewTask")}
          </p>
          <form
            className="flex gap-2"
            onSubmit={(event_) => {
              event_.preventDefault();
              submit();
            }}
          >
            <Input
              value={taskName}
              onChange={(event_) => setTaskName(event_.target.value)}
              placeholder={t("dayTaskPlaceholder")}
              aria-label={t("dayTaskPlaceholder")}
              maxLength={255}
              disabled={saveTask.isPending}
            />
            <Button type="submit" size="sm" disabled={saveTask.isPending || taskName.trim().length === 0}>
              <Plus className="size-4" aria-hidden />
              {t("dayCreate")}
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">{t("dayCreateHint")}</p>
        </div>

        <DialogFooter className="sm:justify-start">
          <Button variant="ghost" size="sm" onClick={onClose}>
            {tCommon("close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CalendarView({ onOpenEvent }: { onOpenEvent: (target: CalendarEventTarget) => void }) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  const [monthOffset, setMonthOffset] = useState(0);
  const [disabledSources, setDisabledSources] = useState<ReadonlySet<CalendarSource>>(new Set());
  const [dayDialog, setDayDialog] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [icalBusy, setIcalBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);

  const stockQuery = useStock();
  const tasksQuery = useTasks();
  const choresQuery = useChoresCurrent();
  const choreObjectsQuery = useChoreObjects();
  const batteriesQuery = useBatteriesCurrent();
  const mealPlanQuery = useMealPlanEntries();
  const sectionsQuery = useMealPlanSections();
  const recipesQuery = useRecipes();
  // Product names for meal-plan product events (stock may lack a product row).
  const productsQuery = useProducts();

  const failed = [stockQuery, tasksQuery, choresQuery, batteriesQuery, mealPlanQuery].find((query) => query.isError);
  const loading =
    stockQuery.isLoading || tasksQuery.isLoading || choresQuery.isLoading || batteriesQuery.isLoading || mealPlanQuery.isLoading;

  const events = useMemo(
    () =>
      buildCalendarEvents({
        stock: (stockQuery.data ?? []).map((item) => ({
          ...item,
          product: productsQuery.data?.find((product) => product.id === item.product_id) ?? item.product,
        })),
        tasks: tasksQuery.data ?? [],
        chores: choresQuery.data ?? [],
        choreObjects: choreObjectsQuery.data ?? [],
        batteries: batteriesQuery.data ?? [],
        mealPlan: mealPlanQuery.data ?? [],
        sections: sectionsQuery.data ?? [],
        recipes: recipesQuery.data ?? [],
      }),
    [stockQuery.data, productsQuery.data, tasksQuery.data, choresQuery.data, choreObjectsQuery.data, batteriesQuery.data, mealPlanQuery.data, sectionsQuery.data, recipesQuery.data],
  );

  const visible = useMemo(
    () => events.filter((event) => !disabledSources.has(event.source)),
    [events, disabledSources],
  );
  const byDay = useMemo(() => eventsByDay(visible), [visible]);

  const now = useMemo(() => new Date(), []);
  const monthDate = useMemo(
    () => new Date(now.getFullYear(), now.getMonth() + monthOffset, 1),
    [now, monthOffset],
  );
  const monthTitle = useMemo(() => {
    const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(monthDate);
    return `${monthName} ${monthDate.getFullYear()}`;
  }, [monthDate, locale]);
  const weeks = useMemo(
    () => monthMatrix(monthDate.getFullYear(), monthDate.getMonth()),
    [monthDate],
  );

  const monthEvents = useMemo(
    () => visible.filter((event) => isSameMonth(event.day, monthDate.getFullYear(), monthDate.getMonth())),
    [visible, monthDate],
  );
  const counts = useMemo(() => sourceCounts(monthEvents), [monthEvents]);

  const todayIso = useMemo(() => isoToday(), []);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);

  const toggleSource = (source: CalendarSource): void => {
    setDisabledSources((prev) => {
      const next = new Set(prev);
      if (next.has(source)) next.delete(source);
      else next.add(source);
      return next;
    });
  };

  const downloadIcal = async (): Promise<void> => {
    setIcalBusy(true);
    try {
      const text = await getCalendarIcal();
      const blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "grocy-calendar.ics";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (error: unknown) {
      toast.error(translateGrocyError(error, tCommon));
    } finally {
      setIcalBusy(false);
    }
  };

  const openShare = async (): Promise<void> => {
    setShareBusy(true);
    try {
      const { url } = await getCalendarSharingLink();
      setShareUrl(url);
    } catch (error: unknown) {
      toast.error(translateGrocyError(error, tCommon));
    } finally {
      setShareBusy(false);
    }
  };

  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyShareUrl = async (): Promise<void> => {
    if (shareUrl === null) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch {
      toast.error(tCommon("error"));
    }
  };

  if (failed !== undefined) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{tCommon("error")}</AlertTitle>
        <AlertDescription className="flex items-center gap-3">
          <span>{translateGrocyError(failed.error, tCommon)}</span>
          <Button size="sm" variant="outline" onClick={() => void failed.refetch()}>
            {tCommon("retry")}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  const openEvent = (target: CalendarEventTarget): void => {
    setDayDialog(null);
    onOpenEvent(target);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => setMonthOffset((value) => value - 1)}
            aria-label={t("prevMonth")}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-9"
            onClick={() => setMonthOffset((value) => value + 1)}
            aria-label={t("nextMonth")}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <p className="ml-2 text-base font-semibold capitalize">{monthTitle}</p>
          {monthOffset !== 0 && (
            <Button variant="ghost" size="sm" className="ml-1" onClick={() => setMonthOffset(0)}>
              {t("currentMonth")}
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void downloadIcal()} disabled={icalBusy}>
            <Download className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("icalDownload")}</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => void openShare()} disabled={shareBusy}>
            <Link2 className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t("icalShare")}</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t("sourceFilters")}>
        {CALENDAR_SOURCES.map((source) => {
          const Icon = SOURCE_ICONS[source];
          const enabled = !disabledSources.has(source);
          return (
            <button
              key={source}
              type="button"
              onClick={() => toggleSource(source)}
              aria-pressed={enabled}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                enabled ? "border-transparent bg-muted text-foreground" : "border-dashed text-muted-foreground hover:text-foreground",
              )}
            >
              <span className={cn("size-1.5 rounded-full", SOURCE_DOT[source], !enabled && "opacity-40")} aria-hidden />
              <Icon className="size-3.5" aria-hidden />
              {t(SOURCE_LABEL[source])}
              <span className="tabular-nums text-muted-foreground">{counts[source]}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-2" aria-busy="true">
          <Skeleton className="h-10 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      ) : (
        <>
          {/* Desktop: month grid (Monday-first); a day opens the day card. */}
          <div className="hidden md:block" role="grid" aria-label={monthTitle}>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border text-center text-xs font-medium text-muted-foreground">
              {weekdays.map((label) => (
                <p key={label} className="bg-muted/50 py-2 capitalize">
                  {label}
                </p>
              ))}
            </div>
            <div className="mt-px grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-t-0 bg-border">
              {weeks.flat().map((day) => {
                const inMonth = isSameMonth(day, monthDate.getFullYear(), monthDate.getMonth());
                const dayEvents = byDay.get(day) ?? [];
                const isToday = day === todayIso;
                const dayLabel = localDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
                return (
                  <div
                    key={day}
                    role="gridcell"
                    aria-label={dayLabel}
                    onClick={() => setDayDialog(day)}
                    className={cn(
                      "flex min-h-28 cursor-pointer flex-col gap-0.5 bg-background p-1.5 transition-colors hover:bg-muted/40 focus-within:bg-muted/40 xl:min-h-32",
                      !inMonth && "bg-muted/30",
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setDayDialog(day)}
                        className={cn(
                          "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                          isToday && "bg-primary text-primary-foreground",
                          !isToday && (inMonth ? "text-foreground hover:bg-muted" : "text-muted-foreground/60 hover:bg-muted/60"),
                        )}
                        aria-label={t("openDayCard", { day: dayLabel })}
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
                      <EventPill key={event.id} event={event} onOpen={openEvent} />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mobile: compact month grid; a day opens the day card. */}
          <div className="md:hidden" role="grid" aria-label={monthTitle}>
            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border bg-border text-center text-[11px] font-medium text-muted-foreground">
              {weekdays.map((label) => (
                <p key={label} className="bg-muted/50 py-1.5 capitalize">
                  {label.slice(0, 2)}
                </p>
              ))}
            </div>
            <div className="mt-px grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-t-0 bg-border">
              {weeks.flat().map((day) => {
                const inMonth = isSameMonth(day, monthDate.getFullYear(), monthDate.getMonth());
                const dayEvents = byDay.get(day) ?? [];
                const isToday = day === todayIso;
                const dayLabel = localDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
                const dots = dayEvents.slice(0, 3).map((event) => SOURCE_DOT[event.source]);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setDayDialog(day)}
                    aria-label={t("openDayCard", { day: dayLabel })}
                    className={cn(
                      "flex min-h-12 cursor-pointer flex-col items-center justify-center gap-1 bg-background py-1.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring active:bg-muted/60",
                      !inMonth && "bg-muted/30",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                        isToday && "bg-primary text-primary-foreground",
                        !isToday && (inMonth ? "text-foreground" : "text-muted-foreground/60"),
                      )}
                    >
                      {Number(day.slice(8, 10))}
                    </span>
                    <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                      {dots.map((dot, index) => (
                        <span key={index} className={cn("size-1.5 rounded-full", dot)} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {dayDialog !== null && (
        <DayCard
          day={dayDialog}
          events={byDay.get(dayDialog) ?? []}
          onOpenEvent={openEvent}
          onClose={() => setDayDialog(null)}
        />
      )}

      {shareUrl !== null && (
        <Dialog open onOpenChange={(open) => (!open ? setShareUrl(null) : undefined)}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Link2 className="size-5 text-primary" aria-hidden />
                {t("shareTitle")}
              </DialogTitle>
            </DialogHeader>
            <Input readOnly value={shareUrl} aria-label={t("shareTitle")} onFocus={(event) => event.currentTarget.select()} />
            <DialogFooter>
              <Button variant="ghost" onClick={() => setShareUrl(null)}>
                {tCommon("close")}
              </Button>
              <Button onClick={() => void copyShareUrl()}>
                <Copy className="size-4" aria-hidden />
                {copied ? t("copied") : t("copy")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
