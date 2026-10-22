"use client";

import {
  BatteryCharging,
  Brush,
  CalendarDays,
  ListTodo,
  Package,
  Plus,
  Utensils,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import {
  type CalendarEvent,
  type CalendarEventTarget,
  type CalendarSource,
} from "./calendar-logic";
import { useSaveTask } from "@/modules/household/use-household";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Shared calendar atoms (plans/026 decomposition): source metadata, date
 *  helpers, the event pill, the quick day-task form and the day card. The
 *  orchestrating CalendarView and the grid/agenda renderers live in their
 *  own files. */

type SourceIcon = typeof Package;
export type ViewMode = "month" | "week" | "day" | "list";

export const SOURCE_ICONS: Record<CalendarSource, SourceIcon> = {
  product: Package,
  task: ListTodo,
  chore: Brush,
  battery: BatteryCharging,
  mealplan: Utensils,
};

/** Grocy's default calendar colors (user_settings calendar_color_*). */
export const DEFAULT_SOURCE_COLOR: Record<CalendarSource, string> = {
  product: "#007bff",
  task: "#28a745",
  chore: "#ffc107",
  battery: "#17a2b8",
  mealplan: "#6c757d",
};

export const SOURCE_LABEL: Record<CalendarSource, "sourceProduct" | "sourceTask" | "sourceChore" | "sourceBattery" | "sourceMealPlan"> = {
  product: "sourceProduct",
  task: "sourceTask",
  chore: "sourceChore",
  battery: "sourceBattery",
  mealplan: "sourceMealPlan",
};

export const VIEW_MODES: { value: ViewMode; labelKey: "viewMonth" | "viewWeek" | "viewDay" | "viewList" }[] = [
  { value: "month", labelKey: "viewMonth" },
  { value: "week", labelKey: "viewWeek" },
  { value: "day", labelKey: "viewDay" },
  { value: "list", labelKey: "viewList" },
];

export const VIEW_MODE_VALUES = VIEW_MODES.map((mode) => mode.value);

/** Monday-first weekday initials/short names from a fixed ISO week. */
export function weekdayLabels(locale: string, style: "short" | "long" = "short"): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: style });
  const labels: string[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const date = new Date(2024, 0, day); // 2024-01-01 is a Monday.
    labels.push(style === "short" ? formatter.format(date).replace(".", "") : formatter.format(date));
  }
  return labels;
}

export function localDayDate(iso: string): Date {
  const parts = iso.split("-");
  return new Date(Number(parts[0] ?? 1970), Number(parts[1] ?? 1) - 1, Number(parts[2] ?? 1));
}

export function isoOf(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The Monday-starting week of the anchor date (7 ISO dates). */
export function weekDays(anchor: Date): string[] {
  const monday = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - ((anchor.getDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index);
    return isoOf(day);
  });
}

export const MAX_PILLS = 3;

export function EventPill({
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
export function DayTaskForm({ day, onCreated }: { day: string; onCreated?: () => void }) {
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
export function DayCard({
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

