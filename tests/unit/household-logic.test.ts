import { describe, expect, it } from "vitest";
import {
  batteryCounts,
  batteryFormToBody,
  batteryObjectToForm,
  choreCounts,
  choreFormToBody,
  choreObjectToForm,
  describePeriod,
  filterChores,
  formatAverageHours,
  formatWeeklyDays,
  isNeverSentinel,
  parseAssignmentConfig,
  parseDbTimestamp,
  parseWeeklyDays,
  rescheduleDateToValue,
  rescheduleToBody,
  scheduleStatus,
  sortBatteries,
  sortChores,
  splitTasks,
  taskCounts,
  taskDueStatus,
} from "@/modules/household/household-logic";
import type {
  BatteryCurrent,
  BatteryObject,
  ChoreCurrent,
  ChoreObject,
  TaskObject,
} from "@/lib/grocy/schemas/household";

const NOW = new Date(2026, 9, 18, 12, 0, 0); // 2026-10-18 local
const TS = "2026-10-18 12:00:00";

function makeChoreObject(overrides: Partial<ChoreObject> & { id: number }): ChoreObject {
  return {
    name: `Дело ${overrides.id}`,
    description: null,
    period_type: "weekly",
    period_days: null,
    period_config: "monday",
    period_interval: 1,
    track_date_only: false,
    rollover: false,
    assignment_type: null,
    assignment_config: null,
    next_execution_assigned_to_user_id: null,
    consume_product_on_execution: false,
    product_id: null,
    product_amount: null,
    active: true,
    start_date: null,
    rescheduled_date: null,
    rescheduled_next_execution_assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
    ...overrides,
  };
}

function makeChoreCurrent(overrides: Partial<ChoreCurrent> & { chore_id: number }): ChoreCurrent {
  return {
    id: overrides.chore_id,
    chore_name: `Дело ${overrides.chore_id}`,
    last_tracked_time: null,
    next_estimated_execution_time: null,
    track_date_only: false,
    next_execution_assigned_to_user_id: null,
    is_rescheduled: false,
    is_reassigned: false,
    next_execution_assigned_user: null,
    ...overrides,
  };
}

function makeBatteryCurrent(overrides: Partial<BatteryCurrent> & { battery_id: number }): BatteryCurrent {
  return {
    id: overrides.battery_id,
    last_tracked_time: null,
    next_estimated_charge_time: null,
    battery: {
      id: overrides.battery_id,
      name: `Батарейка ${overrides.battery_id}`,
      description: null,
      used_in: null,
      charge_interval_days: 30,
      active: true,
      row_created_timestamp: TS,
      userfields: null,
    },
    ...overrides,
  };
}

function makeTask(overrides: Partial<TaskObject> & { id: number }): TaskObject {
  return {
    name: `Задача ${overrides.id}`,
    description: null,
    due_date: null,
    done: false,
    done_timestamp: null,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
    ...overrides,
  };
}

// ─── Timestamps & sentinels ──────────────────────────────────────────────────

describe("isNeverSentinel", () => {
  it("null means no schedule", () => {
    expect(isNeverSentinel(null)).toBe(true);
  });
  it("2999-12-31 sentinel means no schedule", () => {
    expect(isNeverSentinel("2999-12-31 23:59:59")).toBe(true);
  });
  it("regular dates are schedules", () => {
    expect(isNeverSentinel("2026-10-19 08:00:00")).toBe(false);
  });
});

describe("parseDbTimestamp", () => {
  it("parses DB local time without timezone shift", () => {
    const parsed = parseDbTimestamp("2026-10-18 09:30:00");
    expect(parsed.getFullYear()).toBe(2026);
    expect(parsed.getMonth()).toBe(9);
    expect(parsed.getDate()).toBe(18);
    expect(parsed.getHours()).toBe(9);
    expect(parsed.getMinutes()).toBe(30);
  });
});

// ─── Schedule math ───────────────────────────────────────────────────────────

describe("scheduleStatus", () => {
  it("classifies overdue", () => {
    expect(scheduleStatus("2026-10-17 23:00:00", NOW)).toBe("overdue");
  });
  it("classifies due today regardless of time", () => {
    expect(scheduleStatus("2026-10-18 23:59:00", NOW)).toBe("dueToday");
    expect(scheduleStatus("2026-10-18 00:01:00", NOW)).toBe("dueToday");
  });
  it("classifies due soon within the 5-day horizon", () => {
    expect(scheduleStatus("2026-10-23 12:00:00", NOW)).toBe("dueSoon");
    expect(scheduleStatus("2026-10-24 12:00:00", NOW)).toBe("scheduled");
  });
  it("null and sentinel mean no schedule", () => {
    expect(scheduleStatus(null, NOW)).toBe("noSchedule");
    expect(scheduleStatus("2999-12-31 23:59:59", NOW)).toBe("noSchedule");
  });
});

describe("taskDueStatus", () => {
  it("no due date", () => {
    expect(taskDueStatus(null, NOW)).toBe("none");
    expect(taskDueStatus("", NOW)).toBe("none");
  });
  it("overdue / today / tomorrow / later", () => {
    expect(taskDueStatus("2026-10-17", NOW)).toBe("overdue");
    expect(taskDueStatus("2026-10-18", NOW)).toBe("today");
    expect(taskDueStatus("2026-10-19", NOW)).toBe("tomorrow");
    expect(taskDueStatus("2026-10-25", NOW)).toBe("later");
  });
});

// ─── Chores: sorting, filtering, counts ─────────────────────────────────────

describe("sortChores", () => {
  const overdue = makeChoreCurrent({ chore_id: 1, next_estimated_execution_time: "2026-10-16 08:00:00" });
  const later = makeChoreCurrent({ chore_id: 2, next_estimated_execution_time: "2026-12-01 08:00:00" });
  const today = makeChoreCurrent({ chore_id: 3, next_estimated_execution_time: "2026-10-18 20:00:00" });
  const none = makeChoreCurrent({ chore_id: 4, next_estimated_execution_time: null });

  it("byNext puts the most urgent first, no-schedule last", () => {
    expect(sortChores([later, none, overdue, today], "byNext", NOW).map((row) => row.chore_id)).toEqual([1, 3, 2, 4]);
  });
  it("ties inside one status sort by next time", () => {
    const a = makeChoreCurrent({ chore_id: 5, next_estimated_execution_time: "2026-10-18 21:00:00" });
    expect(sortChores([a, today], "byNext", NOW).map((row) => row.chore_id)).toEqual([3, 5]);
  });
  it("byName sorts alphabetically", () => {
    expect(sortChores([today, later], "byName", NOW).map((row) => row.chore_name)).toEqual([
      "Дело 2",
      "Дело 3",
    ]);
  });
});

describe("filterChores", () => {
  const rows = [
    makeChoreCurrent({ chore_id: 1, next_estimated_execution_time: "2026-10-16 08:00:00" }),
    makeChoreCurrent({ chore_id: 2, next_estimated_execution_time: "2026-10-18 20:00:00" }),
    makeChoreCurrent({ chore_id: 3, next_estimated_execution_time: "2026-10-21 20:00:00" }),
    makeChoreCurrent({ chore_id: 4, next_estimated_execution_time: "2999-12-31 23:59:59" }),
  ];
  it("all returns everything", () => {
    expect(filterChores(rows, "all", NOW)).toHaveLength(4);
  });
  it("overdue / today pick exact statuses", () => {
    expect(filterChores(rows, "overdue", NOW).map((row) => row.chore_id)).toEqual([1]);
    expect(filterChores(rows, "today", NOW).map((row) => row.chore_id)).toEqual([2]);
  });
  it("soon includes overdue + today + due soon", () => {
    expect(filterChores(rows, "soon", NOW).map((row) => row.chore_id)).toEqual([1, 2, 3]);
  });
  it("noSchedule keeps only sentinel rows", () => {
    expect(filterChores(rows, "noSchedule", NOW).map((row) => row.chore_id)).toEqual([4]);
  });
});

describe("choreCounts", () => {
  it("counts total / overdue / due today", () => {
    const rows = [
      makeChoreCurrent({ chore_id: 1, next_estimated_execution_time: "2026-10-16 08:00:00" }),
      makeChoreCurrent({ chore_id: 2, next_estimated_execution_time: "2026-10-18 20:00:00" }),
      makeChoreCurrent({ chore_id: 3, next_estimated_execution_time: null }),
    ];
    expect(choreCounts(rows, NOW)).toEqual({ total: 3, overdue: 1, dueToday: 1 });
  });
});

// ─── Batteries ───────────────────────────────────────────────────────────────

describe("sortBatteries", () => {
  it("orders by next charge urgency then time", () => {
    const rows = [
      makeBatteryCurrent({ battery_id: 1, next_estimated_charge_time: "2026-12-01 08:00:00" }),
      makeBatteryCurrent({ battery_id: 2, next_estimated_charge_time: "2026-10-15 08:00:00" }),
      makeBatteryCurrent({ battery_id: 3, next_estimated_charge_time: "2026-10-18 22:00:00" }),
    ];
    expect(sortBatteries(rows, NOW).map((row) => row.battery_id)).toEqual([2, 3, 1]);
  });
});

describe("batteryCounts", () => {
  it("counts total / overdue / due today", () => {
    const rows = [
      makeBatteryCurrent({ battery_id: 1, next_estimated_charge_time: "2026-10-15 08:00:00" }),
      makeBatteryCurrent({ battery_id: 2, next_estimated_charge_time: "2026-10-18 22:00:00" }),
      makeBatteryCurrent({ battery_id: 3, next_estimated_charge_time: null }),
    ];
    expect(batteryCounts(rows, NOW)).toEqual({ total: 3, overdue: 1, dueToday: 1 });
  });
});

// ─── Tasks ───────────────────────────────────────────────────────────────────

describe("splitTasks", () => {
  it("splits open (urgent first) and done (latest first)", () => {
    const tasks = [
      makeTask({ id: 1, due_date: "2026-12-01" }),
      makeTask({ id: 2, due_date: "2026-10-16" }),
      makeTask({ id: 3, due_date: null }),
      makeTask({ id: 4, done: true, done_timestamp: "2026-10-10 09:00:00" }),
      makeTask({ id: 5, done: true, done_timestamp: "2026-10-15 09:00:00" }),
    ];
    const { open, done } = splitTasks(tasks, NOW);
    expect(open.map((row) => row.id)).toEqual([2, 1, 3]);
    expect(done.map((row) => row.id)).toEqual([5, 4]);
  });
  it("done rows without timestamp fall back to row_created_timestamp", () => {
    const tasks = [
      makeTask({ id: 7, done: true, done_timestamp: null, row_created_timestamp: "2026-10-12 09:00:00" }),
      makeTask({ id: 8, done: true, done_timestamp: "2026-10-11 09:00:00", row_created_timestamp: "2026-01-01 09:00:00" }),
    ];
    expect(splitTasks(tasks, NOW).done.map((row) => row.id)).toEqual([7, 8]);
  });
});

describe("taskCounts", () => {
  it("counts only open tasks and their due statuses", () => {
    const tasks = [
      makeTask({ id: 1, due_date: "2026-10-17" }),
      makeTask({ id: 2, due_date: "2026-10-18" }),
      makeTask({ id: 3, due_date: "2026-10-25" }),
      makeTask({ id: 4, done: true, due_date: "2026-10-16", done_timestamp: TS }),
    ];
    expect(taskCounts(tasks, NOW)).toEqual({ total: 3, overdue: 1, dueToday: 1 });
  });
});

// ─── Period descriptions ─────────────────────────────────────────────────────

describe("parseWeeklyDays", () => {
  it("maps day names to ISO numbers sorted", () => {
    expect(parseWeeklyDays("thursday,monday")).toEqual([1, 4]);
  });
  it("null and unknown parts yield empty", () => {
    expect(parseWeeklyDays(null)).toEqual([]);
    expect(parseWeeklyDays("monday,funday")).toEqual([1]);
  });
});

describe("formatWeeklyDays", () => {
  it("orders Mon-first and drops trailing dots", () => {
    const ru = formatWeeklyDays([4, 1], "ru");
    expect(ru.startsWith("пн")).toBe(true);
    expect(ru).toContain("чт");
  });
});

describe("describePeriod", () => {
  it("covers every period type", () => {
    const base = {
      period_type: "weekly",
      period_interval: 1,
      period_config: "monday,thursday",
      period_days: null,
    };
    expect(describePeriod({ ...base, period_type: "manually" })).toEqual({ key: "periodManually" });
    expect(describePeriod({ ...base, period_type: "adaptive" })).toEqual({ key: "periodAdaptive" });
    expect(describePeriod({ ...base, period_type: "hourly", period_interval: 3 })).toEqual({ key: "periodHourly", count: 3 });
    expect(describePeriod({ ...base, period_type: "daily", period_interval: 2 })).toEqual({ key: "periodDaily", count: 2 });
    expect(describePeriod(base)).toEqual({ key: "periodWeekly", count: 1, days: [1, 4] });
    expect(describePeriod({ ...base, period_type: "monthly", period_days: 15 })).toEqual({
      key: "periodMonthly",
      count: 1,
      day: 15,
    });
    expect(describePeriod({ ...base, period_type: "yearly" })).toEqual({ key: "periodYearly", count: 1 });
  });
});

describe("formatAverageHours", () => {
  it("formats hours, days and months", () => {
    expect(formatAverageHours(null, "ru")).toBe("—");
    expect(formatAverageHours(36, "ru")).toBe("36 ч");
    expect(formatAverageHours(24 * 10, "ru")).toBe("10 дн");
    expect(formatAverageHours(24 * 100, "ru")).toBe("3 мес");
    expect(formatAverageHours(36, "en")).toBe("36 h");
  });
});

// ─── Chore form ↔ wire mapping ───────────────────────────────────────────────

describe("choreObjectToForm / choreFormToBody", () => {
  it("round-trips a weekly chore with product consumption", () => {
    const object = makeChoreObject({
      id: 9,
      name: "Уборка",
      description: "Быстрая",
      period_type: "weekly",
      period_config: "monday,thursday",
      period_interval: 1,
      track_date_only: true,
      rollover: true,
      consume_product_on_execution: true,
      product_id: 3,
      product_amount: 1.5,
      start_date: "2026-10-01",
    });
    const form = choreObjectToForm(object);
    expect(form.weeklyDays).toEqual([1, 4]);
    expect(form.trackDateOnly).toBe(true);
    expect(form.productId).toBe("3");
    const body = choreFormToBody(form);
    expect(body.name).toBe("Уборка");
    expect(body.period_type).toBe("weekly");
    expect(body.period_config).toBe("monday,thursday");
    expect(body.period_days).toBeNull();
    expect(body.track_date_only).toBe(1);
    expect(body.rollover).toBe(1);
    expect(body.product_id).toBe(3);
    expect(body.product_amount).toBe(1.5);
    expect(body.start_date).toBe("2026-10-01");
  });
  it("monthly chore maps period_days to day of month", () => {
    const object = makeChoreObject({ id: 10, period_type: "monthly", period_days: 15, period_config: null });
    const body = choreFormToBody(choreObjectToForm(object));
    expect(body.period_days).toBe(15);
    expect(body.period_config).toBeNull();
  });
  it("manually/adaptive force interval 1 and drop product consumption", () => {
    const object = makeChoreObject({ id: 11, period_type: "manually", period_interval: 5 });
    const body = choreFormToBody({
      ...choreObjectToForm(object),
      periodInterval: 5,
      consumeProduct: false,
    });
    expect(body.period_interval).toBe(1);
    expect(body.product_id).toBeNull();
    expect(body.product_amount).toBeNull();
  });
  it("empty description becomes null, missing start date omitted", () => {
    const object = makeChoreObject({ id: 12, start_date: null });
    const body = choreFormToBody({ ...choreObjectToForm(object), description: "   " });
    expect(body.description).toBeNull();
    expect(body.start_date).toBeUndefined();
  });
});

// ─── Assignment rotation (plans/009) ─────────────────────────────────────────

describe("assignment mapping", () => {
  it("parses comma-joined user ids and drops garbage", () => {
    expect(parseAssignmentConfig("1,3")).toEqual([1, 3]);
    expect(parseAssignmentConfig("")).toEqual([]);
    expect(parseAssignmentConfig(null)).toEqual([]);
    expect(parseAssignmentConfig(" 2 , x , 7 ")).toEqual([2, 7]);
    expect(parseAssignmentConfig("0,-1")).toEqual([]);
  });
  it("round-trips assignment type and user list", () => {
    const object = makeChoreObject({
      id: 20,
      assignment_type: "who-least-did-first",
      assignment_config: "1,2",
    });
    const form = choreObjectToForm(object);
    expect(form.assignmentType).toBe("who-least-did-first");
    expect(form.assignmentUserIds).toEqual([1, 2]);
    const body = choreFormToBody(form);
    expect(body.assignment_type).toBe("who-least-did-first");
    expect(body.assignment_config).toBe("1,2");
  });
  it("null type becomes no-assignment with null config", () => {
    const form = choreObjectToForm(makeChoreObject({ id: 21 }));
    expect(form.assignmentType).toBe("no-assignment");
    const body = choreFormToBody(form);
    expect(body.assignment_type).toBe("no-assignment");
    expect(body.assignment_config).toBeNull();
  });
  it("rotation without users still submits null config", () => {
    const object = makeChoreObject({ id: 22, assignment_type: "random" });
    const body = choreFormToBody(choreObjectToForm(object));
    expect(body.assignment_type).toBe("random");
    expect(body.assignment_config).toBeNull();
  });
});

// ─── Chore reschedule body (plans/009) ───────────────────────────────────────

describe("reschedule mapping", () => {
  it("datetime-local input becomes a DB timestamp", () => {
    expect(rescheduleDateToValue("2026-10-25T14:30", false)).toBe("2026-10-25 14:30:00");
    expect(rescheduleDateToValue("2026-10-25T14:30:00", false)).toBe("2026-10-25 14:30:00");
  });
  it("date-only chore keeps the bare date", () => {
    expect(rescheduleDateToValue("2026-10-25", true)).toBe("2026-10-25");
    expect(rescheduleDateToValue("2026-10-25T09:00", true)).toBe("2026-10-25");
  });
  it("empty input becomes null (clears the override)", () => {
    expect(rescheduleDateToValue("", false)).toBeNull();
    expect(rescheduleDateToValue("   ", true)).toBeNull();
  });
  it("body carries exactly the two reschedule columns", () => {
    expect(rescheduleToBody({ dateValue: "2026-10-25", userId: 2 })).toEqual({
      rescheduled_date: "2026-10-25",
      rescheduled_next_execution_assigned_to_user_id: 2,
    });
    expect(rescheduleToBody({ dateValue: null, userId: null })).toEqual({
      rescheduled_date: null,
      rescheduled_next_execution_assigned_to_user_id: null,
    });
  });
});

// ─── Battery form ↔ wire mapping ─────────────────────────────────────────────

describe("batteryObjectToForm / batteryFormToBody", () => {
  it("round-trips fields and clamps the interval", () => {
    const object: BatteryObject = {
      id: 21,
      name: "АА пульт",
      description: "Пульт ТВ",
      used_in: "Гостиная",
      charge_interval_days: 30,
      active: true,
      row_created_timestamp: TS,
      userfields: null,
    };
    const form = batteryObjectToForm(object);
    expect(form.usedIn).toBe("Гостиная");
    const body = batteryFormToBody({ ...form, chargeIntervalDays: -4 });
    expect(body.charge_interval_days).toBe(0);
    expect(body.active).toBe(1);
    expect(body.used_in).toBe("Гостиная");
  });
  it("blank used_in becomes null", () => {
    const body = batteryFormToBody({
      id: null,
      name: "ААА",
      description: "",
      usedIn: "  ",
      chargeIntervalDays: 0,
      userfieldValues: null,
      active: false,
    });
    expect(body.used_in).toBeNull();
    expect(body.description).toBeNull();
    expect(body.active).toBe(0);
  });
});
