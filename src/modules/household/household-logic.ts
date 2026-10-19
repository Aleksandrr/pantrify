import type {
  BatteryCurrent,
  BatteryObject,
  ChoreCurrent,
  ChoreObject,
  TaskObject,
} from "@/lib/grocy/schemas/household";
import { formatDbTimestamp } from "@/modules/shopping/shopping-logic";

/**
 * Pure household logic (plans/005): due statuses, sorting, period descriptions
 * and form↔wire mapping for chores. Everything here is unit-tested
 * (tests/unit/household-logic.test.ts).
 */

/** Matches Grocy's default "due soon" horizon (5 days, like stock). */
export const HOUSEHOLD_DUE_SOON_DAYS = 5;

/** Grocy sentinel for "no schedule" (2999-12-31 …). */
export function isNeverSentinel(value: string | null): boolean {
  return value === null || Number(value.slice(0, 4)) >= 2999;
}

/** "YYYY-MM-DD HH:MM:SS" is local server time — parse without timezone shifts. */
export function parseDbTimestamp(value: string): Date {
  return new Date(`${value.slice(0, 10)}T${value.slice(11)}`);
}

export function dbNow(): string {
  return formatDbTimestamp(new Date());
}

export type ScheduleStatus = "overdue" | "dueToday" | "dueSoon" | "scheduled" | "noSchedule";

function daysUntilTimestamp(value: string, now: Date): number {
  const due = parseDbTimestamp(value);
  const dueMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((dueMidnight.getTime() - nowMidnight.getTime()) / 86_400_000);
}

/** Shared schedule math for chores (next execution) and batteries (next charge). */
export function scheduleStatus(
  nextTime: string | null,
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): ScheduleStatus {
  if (isNeverSentinel(nextTime)) return "noSchedule";
  if (nextTime === null) return "noSchedule";
  const days = daysUntilTimestamp(nextTime, now);
  if (days < 0) return "overdue";
  if (days === 0) return "dueToday";
  if (days <= dueSoonDays) return "dueSoon";
  return "scheduled";
}

export type TaskDueStatus = "overdue" | "today" | "tomorrow" | "later" | "none";

/** Tasks use plain ISO dates (no time part). */
export function taskDueStatus(dueDate: string | null, now: Date): TaskDueStatus {
  if (dueDate === null || dueDate.length === 0) return "none";
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00`);
  const nowMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((due.getTime() - nowMidnight.getTime()) / 86_400_000);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return "later";
}

// ─── Sorting & filtering ────────────────────────────────────────────────────

const SCHEDULE_ORDER: Record<ScheduleStatus, number> = {
  overdue: 0,
  dueToday: 1,
  dueSoon: 2,
  scheduled: 3,
  noSchedule: 4,
};

export type ChoreSort = "byNext" | "byName";

/** Sort chores: most urgent schedule first (then name) — or plain by name. */
export function sortChores(
  rows: ChoreCurrent[],
  sort: ChoreSort,
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): ChoreCurrent[] {
  const copy = [...rows];
  if (sort === "byName") {
    copy.sort((a, b) => a.chore_name.localeCompare(b.chore_name, "ru"));
    return copy;
  }
  copy.sort((a, b) => {
    const statusDiff =
      SCHEDULE_ORDER[scheduleStatus(a.next_estimated_execution_time, now, dueSoonDays)] -
      SCHEDULE_ORDER[scheduleStatus(b.next_estimated_execution_time, now, dueSoonDays)];
    if (statusDiff !== 0) return statusDiff;
    if (a.next_estimated_execution_time !== null && b.next_estimated_execution_time !== null) {
      return a.next_estimated_execution_time.localeCompare(b.next_estimated_execution_time);
    }
    return a.chore_name.localeCompare(b.chore_name, "ru");
  });
  return copy;
}

export type ChoreFilter = "all" | "overdue" | "today" | "soon" | "noSchedule";

export function filterChores(
  rows: ChoreCurrent[],
  filter: ChoreFilter,
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): ChoreCurrent[] {
  if (filter === "all") return rows;
  if (filter === "noSchedule") {
    return rows.filter((row) => scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays) === "noSchedule");
  }
  return rows.filter((row) => {
    const status = scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays);
    return filter === "overdue"
      ? status === "overdue"
      : filter === "today"
        ? status === "dueToday"
        : status === "overdue" || status === "dueToday" || status === "dueSoon";
  });
}

export function choreCounts(
  rows: ChoreCurrent[],
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): { total: number; overdue: number; dueToday: number } {
  let overdue = 0;
  let dueToday = 0;
  for (const row of rows) {
    const status = scheduleStatus(row.next_estimated_execution_time, now, dueSoonDays);
    if (status === "overdue") overdue += 1;
    if (status === "dueToday") dueToday += 1;
  }
  return { total: rows.length, overdue, dueToday };
}

/** Batteries: same urgency ordering by next charge. */
export function sortBatteries(
  rows: BatteryCurrent[],
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): BatteryCurrent[] {
  return [...rows].sort((a, b) => {
    const statusDiff =
      SCHEDULE_ORDER[scheduleStatus(a.next_estimated_charge_time, now, dueSoonDays)] -
      SCHEDULE_ORDER[scheduleStatus(b.next_estimated_charge_time, now, dueSoonDays)];
    if (statusDiff !== 0) return statusDiff;
    if (a.next_estimated_charge_time !== null && b.next_estimated_charge_time !== null) {
      return a.next_estimated_charge_time.localeCompare(b.next_estimated_charge_time);
    }
    return a.battery.name.localeCompare(b.battery.name, "ru");
  });
}

export function batteryCounts(
  rows: BatteryCurrent[],
  now: Date,
  dueSoonDays: number = HOUSEHOLD_DUE_SOON_DAYS,
): { total: number; overdue: number; dueToday: number } {
  let overdue = 0;
  let dueToday = 0;
  for (const row of rows) {
    const status = scheduleStatus(row.next_estimated_charge_time, now, dueSoonDays);
    if (status === "overdue") overdue += 1;
    if (status === "dueToday") dueToday += 1;
  }
  return { total: rows.length, overdue, dueToday };
}

/** Split tasks into open (urgent first) and done (latest first). */
export function splitTasks(
  rows: TaskObject[],
  now: Date,
): { open: TaskObject[]; done: TaskObject[] } {
  const open = rows.filter((row) => !row.done);
  const done = rows.filter((row) => row.done);
  open.sort((a, b) => {
    const statusOrder = (row: TaskObject): number => {
      switch (taskDueStatus(row.due_date, now)) {
        case "overdue":
          return 0;
        case "today":
          return 1;
        case "tomorrow":
          return 2;
        case "later":
          return 3;
        default:
          return 4;
      }
    };
    const diff = statusOrder(a) - statusOrder(b);
    if (diff !== 0) return diff;
    if (a.due_date !== null && b.due_date !== null) return a.due_date.localeCompare(b.due_date);
    return a.name.localeCompare(b.name, "ru");
  });
  done.sort((a, b) =>
    (b.done_timestamp ?? b.row_created_timestamp).localeCompare(a.done_timestamp ?? a.row_created_timestamp),
  );
  return { open, done };
}

export function taskCounts(rows: TaskObject[], now: Date): { total: number; overdue: number; dueToday: number } {
  const { open } = splitTasks(rows, now);
  let overdue = 0;
  let dueToday = 0;
  for (const row of open) {
    const status = taskDueStatus(row.due_date, now);
    if (status === "overdue") overdue += 1;
    if (status === "today") dueToday += 1;
  }
  return { total: open.length, overdue, dueToday };
}

// ─── Period description (chore schedule) ────────────────────────────────────

export type PeriodType = "manually" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "adaptive";

export const PERIOD_TYPES: readonly PeriodType[] = [
  "manually",
  "hourly",
  "daily",
  "weekly",
  "monthly",
  "yearly",
  "adaptive",
];

/** weekly period_config "monday,thursday" → ISO weekday numbers (1 = Mon … 7 = Sun). */
export function parseWeeklyDays(config: string | null): number[] {
  if (config === null) return [];
  const names: Record<string, number> = {
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
    sunday: 7,
  };
  return config
    .split(",")
    .map((part) => names[part.trim().toLowerCase()] ?? 0)
    .filter((day) => day > 0)
    .sort((a, b) => a - b);
}

/** ISO weekday numbers → localized short names, Mon-first. */
export function formatWeeklyDays(days: readonly number[], locale: string): string {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const ordered = [1, 2, 3, 4, 5, 6, 7].filter((day) => days.includes(day));
  return ordered
    .map((day) => {
      // 2026-10-05 was a Monday → offset by (day - 1).
      const date = new Date(Date.UTC(2026, 9, 4 + day));
      return formatter.format(date).replace(".", "");
    })
    .join(", ");
}

/** Descriptor the UI translates (keeps this module i18n-free and testable). */
export type PeriodDescription =
  | { key: "periodManually" }
  | { key: "periodAdaptive" }
  | { key: "periodHourly"; count: number }
  | { key: "periodDaily"; count: number }
  | { key: "periodWeekly"; count: number; days: number[] }
  | { key: "periodMonthly"; count: number; day: number }
  | { key: "periodYearly"; count: number };

export function describePeriod(
  chore: Pick<ChoreObject, "period_type" | "period_interval" | "period_config" | "period_days">,
): PeriodDescription {
  const interval = Math.max(1, chore.period_interval);
  switch (chore.period_type) {
    case "hourly":
      return { key: "periodHourly", count: interval };
    case "daily":
      return { key: "periodDaily", count: interval };
    case "weekly":
      return { key: "periodWeekly", count: interval, days: parseWeeklyDays(chore.period_config) };
    case "monthly":
      return { key: "periodMonthly", count: interval, day: chore.period_days ?? 1 };
    case "yearly":
      return { key: "periodYearly", count: interval };
    case "adaptive":
      return { key: "periodAdaptive" };
    default:
      return { key: "periodManually" };
  }
}

/** Human-readable average frequency (chore detail). */
export function formatAverageHours(hours: number | null, locale: string): string {
  if (hours === null || hours <= 0) return "—";
  if (hours < 48) return `${Math.round(hours)} ${locale === "ru" ? "ч" : "h"}`;
  const days = hours / 24;
  if (days < 90) return `${Math.round(days)} ${locale === "ru" ? "дн" : "d"}`;
  return `${Math.round(days / 30)} ${locale === "ru" ? "мес" : "mo"}`;
}

// ─── Chore form ↔ wire mapping ─────────────────────────────────────────────

/** Assignment rotation types (ChoresService constants; plans/009). */
export const ASSIGNMENT_TYPES = [
  "no-assignment",
  "random",
  "in-alphabetical-order",
  "who-least-did-first",
] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

/** Parses "1,3" assignment_config → [1, 3]; null/"" → []. */
export function parseAssignmentConfig(config: string | null): number[] {
  if (config === null) return [];
  return config
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((id) => Number.isFinite(id) && id > 0);
}

export interface ChoreFormValues {
  id: number | null;
  name: string;
  description: string;
  periodType: PeriodType;
  periodInterval: number;
  weeklyDays: number[];
  monthlyDay: number;
  trackDateOnly: boolean;
  rollover: boolean;
  active: boolean;
  startDate: string;
  consumeProduct: boolean;
  productId: string;
  productAmount: number;
  assignmentType: AssignmentType;
  assignmentUserIds: number[];
  userfieldValues: Record<string, string> | null;
}

export function choreObjectToForm(chore: ChoreObject): ChoreFormValues {
  return {
    id: chore.id,
    name: chore.name,
    description: chore.description ?? "",
    periodType: (chore.period_type as PeriodType) ?? "manually",
    periodInterval: Math.max(1, chore.period_interval),
    weeklyDays: parseWeeklyDays(chore.period_config),
    monthlyDay: chore.period_days ?? 1,
    trackDateOnly: chore.track_date_only,
    rollover: chore.rollover,
    active: chore.active,
    startDate: chore.start_date?.slice(0, 10) ?? "",
    consumeProduct: chore.consume_product_on_execution,
    productId: chore.product_id !== null ? String(chore.product_id) : "none",
    productAmount: chore.product_amount ?? 1,
    assignmentType: (chore.assignment_type as AssignmentType | null) ?? "no-assignment",
    assignmentUserIds: parseAssignmentConfig(chore.assignment_config),
    userfieldValues: null,
  };
}

const DAY_NAMES: Record<number, string> = {
  1: "monday",
  2: "tuesday",
  3: "wednesday",
  4: "thursday",
  5: "friday",
  6: "saturday",
  7: "sunday",
};

/** PUT/POST body for /objects/chores (plans/009: assignment fields included). */
export function choreFormToBody(values: ChoreFormValues): Record<string, unknown> {
  const body: Record<string, unknown> = {
    name: values.name,
    description: values.description.trim().length > 0 ? values.description : null,
    period_type: values.periodType,
    period_interval:
      values.periodType === "manually" || values.periodType === "adaptive"
        ? 1
        : Math.max(1, Math.round(values.periodInterval)),
    period_config:
      values.periodType === "weekly" ? values.weeklyDays.map((day) => DAY_NAMES[day]).join(",") : null,
    period_days: values.periodType === "monthly" ? Math.min(31, Math.max(1, Math.round(values.monthlyDay))) : null,
    track_date_only: values.trackDateOnly ? 1 : 0,
    rollover: values.rollover ? 1 : 0,
    active: values.active ? 1 : 0,
    consume_product_on_execution: values.consumeProduct ? 1 : 0,
    product_id: values.consumeProduct && values.productId !== "none" ? Number(values.productId) : null,
    product_amount: values.consumeProduct && values.productId !== "none" ? Math.max(0.01, values.productAmount) : null,
    // Stock UI always submits a type (hidden "no-assignment" when the feature
    // flag is off) and a comma-joined user list; null config = no rotation.
    assignment_type: values.assignmentType,
    assignment_config:
      values.assignmentType !== "no-assignment" && values.assignmentUserIds.length > 0
        ? values.assignmentUserIds.join(",")
        : null,
  };
  if (values.startDate.length > 0) body.start_date = values.startDate;
  return body;
}

// ─── Chore reschedule (PUT /objects/chores/{id}, plans/009) ─────────────────

/** Datetime-local input ("YYYY-MM-DDTHH:MM") → Grocy column value. */
export function rescheduleDateToValue(input: string, trackDateOnly: boolean): string | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) return null;
  if (trackDateOnly) return trimmed.slice(0, 10);
  return trimmed.replace("T", " ").padEnd(19, ":00").slice(0, 19);
}

/** Body for the reschedule PUT — only the two reschedule columns (PUT merges). */
export function rescheduleToBody(input: {
  dateValue: string | null;
  userId: number | null;
}): Record<string, unknown> {
  return {
    rescheduled_date: input.dateValue,
    rescheduled_next_execution_assigned_to_user_id: input.userId,
  };
}

// ─── Battery form ↔ wire mapping ───────────────────────────────────────────

export interface BatteryFormValues {
  id: number | null;
  name: string;
  description: string;
  usedIn: string;
  chargeIntervalDays: number;
  active: boolean;
  userfieldValues: Record<string, string> | null;
}

export function batteryObjectToForm(battery: BatteryObject): BatteryFormValues {
  return {
    id: battery.id,
    name: battery.name,
    description: battery.description ?? "",
    usedIn: battery.used_in ?? "",
    chargeIntervalDays: battery.charge_interval_days,
    active: battery.active,
    userfieldValues: null,
  };
}

export function batteryFormToBody(values: BatteryFormValues): Record<string, unknown> {
  return {
    name: values.name,
    description: values.description.trim().length > 0 ? values.description : null,
    used_in: values.usedIn.trim().length > 0 ? values.usedIn : null,
    charge_interval_days: Math.max(0, Math.round(values.chargeIntervalDays)),
    active: values.active ? 1 : 0,
  };
}
