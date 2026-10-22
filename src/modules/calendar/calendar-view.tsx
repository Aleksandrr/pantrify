"use client";

import { ChevronLeft, ChevronRight, Download, Link2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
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
import {
  DEFAULT_SOURCE_COLOR,
  SOURCE_ICONS,
  SOURCE_LABEL,
  VIEW_MODES,
  VIEW_MODE_VALUES,
  type ViewMode,
  DayCard,
  isoOf,
  localDayDate,
  weekDays,
  weekdayLabels,
} from "./calendar-shared";
import { MonthGrid, WeekGrid } from "./calendar-grids";
import { CalendarShareDialog, DayAgenda, ListAgenda } from "./calendar-agenda";
import { getCalendarIcal, getCalendarSharingLink } from "@/lib/grocy/endpoints/files";
import { translateGrocyError } from "@/lib/grocy/errors";
import { settingString, useUserSettings } from "@/modules/settings/use-user-settings";
import { usePermissions } from "@/modules/user/use-permissions";
import { useStock, useProducts } from "@/modules/stock/use-stock";
import { useTasks, useChoresCurrent, useChoreObjects, useBatteriesCurrent } from "@/modules/household/use-household";
import { useMealPlanEntries, useMealPlanSections, useRecipes } from "@/modules/recipes/use-recipes";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useSwipeTabs } from "@/components/app-shell/swipe-tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Calendar view (plans/008 + iterations #10–#11): standalone aggregation of
 *  the five Grocy event sources with Grocy's four view modes — month, week,
 *  day and list — plus the day card (schedule + quick task creation) and iCal
 *  export/subscription. Event colors come from the user's Grocy settings
 *  (calendar_color_*, editable in settings → calendar). The client-only
 *  warranty (#15) and all-dates asset (#17) sources were removed by the
 *  person's explicit call — custom-asset dates are NOT calendar events. */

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
        <MonthGrid
          weeks={weeks}
          byDay={byDay}
          weekdays={weekdays}
          anchor={anchor}
          todayIso={todayIso}
          periodTitle={periodTitle}
          colors={colors}
          dayLabel={dayLabel}
          onDayClick={setDayDialog}
          onOpenEvent={openEvent}
        />
      ) : viewMode === "week" ? (
        <WeekGrid
          week={week}
          byDay={byDay}
          weekdaysLong={weekdaysLong}
          todayIso={todayIso}
          colors={colors}
          dayLabel={dayLabel}
          onDayClick={setDayDialog}
          onOpenEvent={openEvent}
        />
      ) : viewMode === "day" ? (
        <DayAgenda
          anchorIso={anchorIso}
          periodTitle={periodTitle}
          byDay={byDay}
          colors={colors}
          canCreateTask={canCreateTask}
          onOpenEvent={openEvent}
        />
      ) : (
        <ListAgenda
          byDay={byDay}
          anchor={anchor}
          colors={colors}
          dayLabel={dayLabel}
          onDayClick={setDayDialog}
          onOpenEvent={openEvent}
        />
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
        <CalendarShareDialog
          shareUrl={shareUrl}
          copied={copied}
          onCopy={() => void copyShareUrl()}
          onClose={() => setShareUrl(null)}
        />
      )}
    </div>
  );
}
