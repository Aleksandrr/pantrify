"use client";

import { CalendarClock, CalendarOff, CircleOff, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { formatRelativeDays, formatShortDate } from "@/lib/format";
import { daysUntil } from "@/lib/stock-logic";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { useCurrency } from "@/modules/stock/use-stock";
import { useEntityUserfields } from "@/modules/master-data/use-custom-data";
import type { Userfield } from "@/lib/grocy/schemas/custom";
import {
  type ScheduleStatus,
  type TaskDueStatus,
  describePeriod,
  formatWeeklyDays,
} from "./household-logic";
import type { ChoreObject } from "@/lib/grocy/schemas/household";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";

/** Weekday numbers as Grocy stores them (Mon=1 … Sun=7). */
export const WEEKDAY_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Short localized weekday names aligned with WEEKDAY_NUMBERS. */
export function useWeekdayNames(): string[] {
  const locale = useLocale();
  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
    return WEEKDAY_NUMBERS.map((day) => formatter.format(new Date(Date.UTC(2026, 9, 4 + day))).replace(".", ""));
  }, [locale]);
}

/** Shared dialog footer with error line + cancel/save buttons. */
export function SaveRow({ busy, error, onCancel }: { busy: boolean; error: unknown; onCancel: () => void }) {
  const tCommon = useTranslations("common");
  return (
    <>
      {error !== null && error !== undefined && (
        <p className="text-sm text-destructive" role="alert">
          {error instanceof Error && error.message.length > 0 ? error.message : tCommon("error")}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
          {tCommon("cancel")}
        </Button>
        <Button type="submit" disabled={busy}>
          {tCommon("save")}
        </Button>
      </DialogFooter>
    </>
  );
}

/** daysUntil for full DB timestamps ("YYYY-MM-DD HH:MM:SS"). */
function daysUntilDb(value: string, now: Date): number {
  return daysUntil(value.slice(0, 10), now);
}

/** Schedule badge for chores (next execution) and batteries (next charge). */
export function ScheduleBadge({ status, time }: { status: ScheduleStatus; time: string | null }) {
  const t = useTranslations("household");
  const locale = useLocale();

  if (status === "noSchedule") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
        <CircleOff className="size-3.5" aria-hidden />
        {t("noSchedule")}
      </span>
    );
  }
  if (time === null) return null;

  if (status === "overdue") {
    const relative = formatRelativeDays(daysUntilDb(time, new Date()), locale);
    return (
      // CalendarClock, not AlertTriangle: the date stays a date — the
      // destructive color and «Просрочено» carry the urgency, and the
      // calendar glyph no longer "disappears" the moment a chore runs late.
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        <CalendarClock className="size-3.5" aria-hidden />
        {t("overdueBadge")}: {relative}
      </span>
    );
  }
  if (status === "dueToday") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
        <CalendarClock className="size-3.5" aria-hidden />
        {t("dueToday")}
      </span>
    );
  }
  if (status === "dueSoon") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
        <Sparkles className="size-3.5" aria-hidden />
        {t("dueSoonBadge")} · {formatShortDate(time.slice(0, 10), locale)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarClock className="size-3.5" aria-hidden />
      {formatShortDate(time.slice(0, 10), locale)}
    </span>
  );
}

/** Translated human schedule line ("каждую неделю по пн, чт"). */
export function PeriodLabel({ chore, className }: { chore: ChoreObject; className?: string }) {
  const t = useTranslations("household");
  const locale = useLocale();
  const desc = describePeriod(chore);
  switch (desc.key) {
    case "periodManually":
      return <span className={className}>{t("periodManually")}</span>;
    case "periodAdaptive":
      return <span className={className}>{t("periodAdaptive")}</span>;
    case "periodHourly":
      return <span className={className}>{t("periodHourly", { count: desc.count })}</span>;
    case "periodDaily":
      return <span className={className}>{t("periodDaily", { count: desc.count })}</span>;
    case "periodWeekly":
      return (
        <span className={className}>
          {t("periodWeekly", { count: desc.count })} {t("weeklyOn", { days: formatWeeklyDays(desc.days, locale) })}
        </span>
      );
    case "periodMonthly":
      return (
        <span className={className}>
          {t("periodMonthly", { count: desc.count })}, {t("monthlyOn", { count: desc.day })}
        </span>
      );
    case "periodYearly":
      return <span className={className}>{t("periodYearly", { count: desc.count })}</span>;
  }
}

/** Small dot chip for user names (assignee / done-by). */
export function UserChip({ name, muted = false }: { name: string; muted?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-40 items-center gap-1 truncate rounded-full border px-2 py-0.5 text-xs",
        muted ? "text-muted-foreground" : "text-foreground",
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-primary/60" aria-hidden />
      <span className="truncate">{name}</span>
    </span>
  );
}

/** Muted "hand-shifted next execution" badge (plans/009 reschedule). */
export function RescheduledBadge({ date }: { date: string }) {
  const t = useTranslations("household");
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
      title={t("rescheduledFact", { when: date })}
    >
      <CalendarOff className="size-3.5" aria-hidden />
      {t("rescheduledBadge")}
    </span>
  );
}

/** Due badge for tasks (plain ISO dates — no time part). */
export function TaskDueBadge({ status, dueDate }: { status: TaskDueStatus; dueDate: string | null }) {
  const t = useTranslations("household");
  const locale = useLocale();

  if (status === "none") {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground/70">
        <CircleOff className="size-3.5" aria-hidden />
        {t("noDueDate")}
      </span>
    );
  }
  if (status === "overdue") {
    const relative = formatRelativeDays(daysUntil(dueDate?.slice(0, 10) ?? "", new Date()), locale);
    return (
      // CalendarClock, not AlertTriangle — see ScheduleBadge.
      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
        <CalendarClock className="size-3.5" aria-hidden />
        {t("overdueBadge")}: {relative}
      </span>
    );
  }
  if (status === "today") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-xs font-medium text-warning">
        <CalendarClock className="size-3.5" aria-hidden />
        {t("dueToday")}
      </span>
    );
  }
  if (status === "tomorrow") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
        <Sparkles className="size-3.5" aria-hidden />
        {t("dueTomorrow")}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
      <CalendarClock className="size-3.5" aria-hidden />
      {formatShortDate(dueDate?.slice(0, 10) ?? "", locale)}
    </span>
  );
}

/** Read-only custom field values for detail dialogs (chore / battery /
 *  equipment): hidden when the entity has no fields or no filled values.
 *  Iteration #64: money fields format with the currency sign like the asset
 *  record card (useCurrency + formatPrice). */
export function UserfieldFacts({
  entityKey,
  values,
}: {
  entityKey: "chores" | "batteries" | "equipment" | "tasks";
  values: Record<string, unknown> | null | undefined;
}) {
  const tCommon = useTranslations("common");
  const locale = useLocale();
  const currency = useCurrency();
  const { data: userfields } = useEntityUserfields(entityKey);
  const rows = (userfields ?? [])
    .map((field: Userfield) => {
      const raw = values?.[field.name];
      if (field.type === "checkbox") {
        // Iteration #65: a legacy non-binary value (a type change) shows
        // the raw string instead of hiding behind the binary yes/no.
        if (raw === "1" || raw === 1) return { field, value: tCommon("yes") };
        if (typeof raw === "string" && raw !== "0" && raw.length > 0) return { field, value: raw };
        return { field, value: "" };
      }
      const value =
        typeof raw === "string" ? formatUserfieldValue(field, raw, { currency, locale }) : "";
      return { field, value };
    })
    .filter((row) => row.value.length > 0);
  if (rows.length === 0) return null;
  return (
    <dl className="space-y-1 text-sm">
      {rows.map(({ field, value }) => (
        <div key={field.id} className="flex gap-2">
          <dt className="shrink-0 text-muted-foreground">{field.caption}:</dt>
          <dd className="min-w-0 font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
