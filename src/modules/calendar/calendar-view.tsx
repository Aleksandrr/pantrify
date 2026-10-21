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
import { settingString, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { useStock, useProducts } from "@/modules/stock/use-stock";
import { useSaveTask, useTasks, useChoresCurrent, useChoreObjects, useBatteriesCurrent } from "@/modules/household/use-household";
import { useMealPlanEntries, useMealPlanSections, useRecipes } from "@/modules/recipes/use-recipes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Calendar view (plans/008 + iterations #10–#11): standalone aggregation of
 *  the five Grocy event sources with Grocy's four view modes — month, week,
 *  day and list — plus the day card (schedule + quick task creation) and iCal
 *  export/subscription. Event colors come from the user's Grocy settings
 *  (calendar_color_*, editable in settings → calendar). The client-only
 *  warranty (#15) and all-dates asset (#17) sources were removed by the
 *  person's explicit call — custom-asset dates are NOT calendar events. */

type SourceIcon = typeof Package;
type ViewMode = "month" | "week" | "day" | "list";

const SOURCE_ICONS: Record<CalendarSource, SourceIcon> = {
  product: Package,
  task: ListTodo,
  chore: Brush,
  battery: BatteryCharging,
  mealplan: Utensils,
};

/** Grocy's default calendar colors (user_settings calendar_color_*). */
const DEFAULT_SOURCE_COLOR: Record<CalendarSource, string> = {
  product: "#007bff",
  task: "#28a745",
  chore: "#ffc107",
  battery: "#17a2b8",
  mealplan: "#6c757d",
};

const SOURCE_LABEL: Record<CalendarSource, "sourceProduct" | "sourceTask" | "sourceChore" | "sourceBattery" | "sourceMealPlan"> = {
  product: "sourceProduct",
  task: "sourceTask",
  chore: "sourceChore",
  battery: "sourceBattery",
  mealplan: "sourceMealPlan",
};

const VIEW_MODES: { value: ViewMode; labelKey: "viewMonth" | "viewWeek" | "viewDay" | "viewList" }[] = [
  { value: "month", labelKey: "viewMonth" },
  { value: "week", labelKey: "viewWeek" },
  { value: "day", labelKey: "viewDay" },
  { value: "list", labelKey: "viewList" },
];

const VIEW_MODE_VALUES = VIEW_MODES.map((mode) => mode.value);

/** Monday-first weekday initials/short names from a fixed ISO week. */
function weekdayLabels(locale: string, style: "short" | "long" = "short"): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: style });
  const labels: string[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(2024, 0, day); // 2024-01-01 is a Monday.
    labels.push(style === "short" ? formatter.format(date).replace(".", "") : formatter.format(date));
  }
  return labels;
}

function localDayDate(iso: string): Date {
  const parts = iso.split("-");
  return new Date(Number(parts[0] ?? 1970), Number(parts[1] ?? 1) - 1, Number(parts[2] ?? 1));
}

function isoOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The Monday-starting week of the anchor date (7 ISO dates). */
function weekDays(anchor: Date): string[] {
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - ((anchor.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    return isoOf(day);
  });
}

const MAX_PILLS = 3;

function EventPill({
  event,
  color,
  onOpen,
  tall,
}: {
  event: CalendarEvent;
  color: string;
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
        "flex w-full items-center gap-1 rounded-md border-l-2 px-1 text-left text-[11px] leading-none transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
        tall ? "h-7" : "h-5",
      )}
      style={{ borderLeftColor: color }}
      title={event.time !== null ? `${event.time} · ${event.title}` : event.title}
      aria-label={`${t(SOURCE_LABEL[event.source])}: ${event.title}`}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
      {event.time !== null && <span className="shrink-0 tabular-nums text-muted-foreground">{event.time}</span>}
      <Icon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate">{event.title}</span>
    </button>
  );
}

/** Quick "create task for this day" form (day card + day view). */
function DayTaskForm({ day, onCreated }: { day: string; onCreated?: () => void }) {
  const t = useTranslations("calendar");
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
    <form
      className="flex gap-2"
      onSubmit={(event_) => {
        event_.preventDefault();
        submit();
        onCreated?.();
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
  );
}

/** Day card: the day's schedule plus a quick "create task for this day". */
function DayCard({
  day,
  events,
  colors,
  canCreateTask,
  onOpenEvent,
  onClose,
}: {
  day: string;
  events: readonly CalendarEvent[];
  colors: Record<CalendarSource, string>;
  canCreateTask: boolean;
  onOpenEvent: (target: CalendarEventTarget) => void;
  onClose: () => void;
}) {
  const t = useTranslations("calendar");
  const tCommon = useTranslations("common");
  const locale = useLocale();

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="sm:max-w-md">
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
                  <EventPill
                    event={event}
                    color={colors[event.source]}
                    onOpen={(target) => {
                      onClose();
                      onOpenEvent(target);
                    }}
                    tall
                  />
                </li>
              ))}
            </ul>
          )}
        </div>

        {canCreateTask && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("dayNewTask")}</p>
            <DayTaskForm day={day} />
            <p className="text-xs text-muted-foreground">{t("dayCreateHint")}</p>
          </div>
        )}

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

  const [viewMode, setViewMode] = useState<ViewMode>("month");
  // The view-mode switcher is this view's primary segmented control — the
  // swipe target (iteration #20).
  useSwipeTabs({
    values: VIEW_MODE_VALUES,
    current: viewMode,
    step: (delta) => {
      const next = VIEW_MODE_VALUES[VIEW_MODE_VALUES.indexOf(viewMode) + delta];
      if (next !== undefined) setViewMode(next);
    },
  });
  const [anchor, setAnchor] = useState<Date>(() => new Date());
  const [disabledSources, setDisabledSources] = useState<ReadonlySet<CalendarSource>>(new Set());
  const [dayDialog, setDayDialog] = useState<string | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [icalBusy, setIcalBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);

  const { can } = usePermissions();
  const canCreateTask = can("MASTER_DATA_EDIT");

  // Grocy user settings: event colors per source.
  const { data: userSettings } = useUserSettings();
  const colors: Record<CalendarSource, string> = {
    product: settingString(userSettings, "calendar_color_products", DEFAULT_SOURCE_COLOR.product),
    task: settingString(userSettings, "calendar_color_tasks", DEFAULT_SOURCE_COLOR.task),
    chore: settingString(userSettings, "calendar_color_chores", DEFAULT_SOURCE_COLOR.chore),
    battery: settingString(userSettings, "calendar_color_batteries", DEFAULT_SOURCE_COLOR.battery),
    mealplan: settingString(userSettings, "calendar_color_meal_plan", DEFAULT_SOURCE_COLOR.mealplan),
  };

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

  const failed = [stockQuery, tasksQuery, choresQuery, batteriesQuery, mealPlanQuery].find(
    (query) => query.isError,
  );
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

  const todayIso = useMemo(() => isoToday(), []);
  const weekdays = useMemo(() => weekdayLabels(locale), [locale]);
  const weekdaysLong = useMemo(() => weekdayLabels(locale, "long"), [locale]);

  // Period of the current view mode, derived from the anchor.
  const anchorMonth = useMemo(() => new Date(anchor.getFullYear(), anchor.getMonth(), 1), [anchor]);
  const weeks = useMemo(
    () => monthMatrix(anchor.getFullYear(), anchor.getMonth()),
    [anchor],
  );
  const week = useMemo(() => weekDays(anchor), [anchor]);
  const anchorIso = useMemo(() => isoOf(anchor), [anchor]);

  const monthEvents = useMemo(
    () => visible.filter((event) => isSameMonth(event.day, anchor.getFullYear(), anchor.getMonth())),
    [visible, anchor],
  );
  const counts = useMemo(() => sourceCounts(monthEvents), [monthEvents]);

  const periodTitle = useMemo(() => {
    switch (viewMode) {
      case "week": {
        const firstIso = week[0] ?? isoOf(anchor);
        const lastIso = week[6] ?? firstIso;
        const first = localDayDate(firstIso);
        const last = localDayDate(lastIso);
        const firstLabel = first.toLocaleDateString(locale, { day: "numeric", month: "short" });
        const lastLabel = last.toLocaleDateString(locale, { day: "numeric", month: "short" });
        return `${firstLabel} – ${lastLabel}`;
      }
      case "day":
        return anchor.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
      case "list":
      case "month":
      default: {
        const monthName = new Intl.DateTimeFormat(locale, { month: "long" }).format(anchorMonth);
        return `${monthName} ${anchorMonth.getFullYear()}`;
      }
    }
  }, [viewMode, week, anchor, anchorMonth, locale]);

  const isToday =
    viewMode === "day"
      ? anchorIso === todayIso
      : viewMode === "week"
        ? week.includes(todayIso)
        : isSameMonth(todayIso, anchor.getFullYear(), anchor.getMonth());

  const step = (direction: 1 | -1): void => {
    const sign = direction;
    setAnchor((prev) => {
      switch (viewMode) {
        case "week":
          return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 7 * sign);
        case "day":
          return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + sign);
        case "list":
        case "month":
        default:
          return new Date(prev.getFullYear(), prev.getMonth() + sign, 1);
      }
    });
  };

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
      const anchorEl = document.createElement("a");
      anchorEl.href = url;
      anchorEl.download = "grocy-calendar.ics";
      anchorEl.click();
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

  const dayLabel = (day: string): string =>
    localDayDate(day).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            onClick={() => step(-1)}
            aria-label={t("prevPeriod")}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            onClick={() => step(1)}
            aria-label={t("nextPeriod")}
          >
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <p className="ml-2 text-base font-semibold capitalize">{periodTitle}</p>
          {!isToday && (
            <Button
              variant="ghost"
              size="sm"
              className="ml-1"
              onClick={() => {
                setAnchor(new Date());
              }}
            >
              {t("today")}
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* View switcher — Grocy's month/week/day/list modes. */}
          <div
            className="flex items-center rounded-lg border p-0.5"
            role="group"
            aria-label={t("viewSwitcher")}
          >
            {VIEW_MODES.map((mode) => (
              <button
                key={mode.value}
                type="button"
                onClick={() => setViewMode(mode.value)}
                aria-pressed={viewMode === mode.value}
                className={cn(
                  "min-h-11 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  viewMode === mode.value
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                {t(mode.labelKey)}
              </button>
            ))}
          </div>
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
              <span
                className={cn("size-1.5 rounded-full", !enabled && "opacity-40")}
                style={{ backgroundColor: colors[source] }}
                aria-hidden
              />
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
      ) : viewMode === "month" ? (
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
                    onClick={() => setDayDialog(day)}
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
                        onClick={() => setDayDialog(day)}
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
                      <EventPill key={event.id} event={event} color={colors[event.source]} onOpen={openEvent} />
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
                    onClick={() => setDayDialog(day)}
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
      ) : viewMode === "week" ? (
        /* Week: one column per weekday with the day's events. */
        <div className="overflow-x-auto">
          <div className="grid min-w-160 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-7">
            {week.map((day, index) => {
              const dayEvents = byDay.get(day) ?? [];
              const isToday = day === todayIso;
              return (
                <div key={day} className={cn("flex min-h-64 flex-col bg-background", index >= 5 && "bg-muted/20")}>
                  <button
                    type="button"
                    onClick={() => setDayDialog(day)}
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
                        <EventPill key={event.id} event={event} color={colors[event.source]} onOpen={openEvent} tall />
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : viewMode === "day" ? (
        /* Day: the agenda for one date + quick task creation. */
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
                  <EventPill event={event} color={colors[event.source]} onOpen={openEvent} tall />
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
      ) : (
        /* List: the anchor month as a chronological agenda. */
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
                  onClick={() => setDayDialog(day)}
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
                      <EventPill event={event} color={colors[event.source]} onOpen={openEvent} tall />
                    </li>
                  ))}
                </ul>
              </section>
            ));
          })()}
        </div>
      )}

      {dayDialog !== null && (
        <DayCard
          day={dayDialog}
          events={byDay.get(dayDialog) ?? []}
          colors={colors}
          canCreateTask={canCreateTask}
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
