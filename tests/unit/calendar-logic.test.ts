import { describe, expect, it } from "vitest";
import {
  CALENDAR_SOURCES,
  buildCalendarEvents,
  compareCalendarEvents,
  eventsByDay,
  isSameMonth,
  isoToday,
  monthMatrix,
  sourceCounts,
  type CalendarEvent,
} from "@/modules/calendar/calendar-logic";
import type { BatteryCurrent, ChoreCurrent, ChoreObject, TaskObject } from "@/lib/grocy/schemas/household";
import type { MealPlanEntry, MealPlanSection, Recipe } from "@/lib/grocy/schemas/recipes";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";

const TS = "2026-10-18 12:00:00";

function choreObject(overrides: Partial<ChoreObject> = {}): ChoreObject {
  return {
    id: 1,
    name: "Вынести мусор",
    description: null,
    period_type: "daily",
    period_days: null,
    period_config: null,
    period_interval: 1,
    track_date_only: true,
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

function choreCurrent(overrides: Partial<ChoreCurrent> = {}): ChoreCurrent {
  return {
    id: 1,
    chore_id: 1,
    chore_name: "Вынести мусор",
    last_tracked_time: null,
    next_estimated_execution_time: "2026-10-19 18:30:00",
    track_date_only: true,
    next_execution_assigned_to_user_id: null,
    is_rescheduled: false,
    is_reassigned: false,
    next_execution_assigned_user: null,
    ...overrides,
  };
}

function task(overrides: Partial<TaskObject> = {}): TaskObject {
  return {
    id: 1,
    name: "Купить фильтр",
    description: null,
    due_date: "2026-10-20",
    done: false,
    done_timestamp: null,
    category_id: null,
    assigned_to_user_id: null,
    row_created_timestamp: TS,
    userfields: null,
    ...overrides,
  };
}

function battery(overrides: Partial<BatteryCurrent> = {}): BatteryCurrent {
  return {
    id: 1,
    battery_id: 1,
    last_tracked_time: null,
    next_estimated_charge_time: "2026-10-21 12:00:00",
    battery: {
      id: 1,
      name: "АА пульт",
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

function stockItem(overrides: Partial<CurrentStockItem> = {}): CurrentStockItem {
  return {
    product_id: 10,
    amount: 1,
    amount_aggregated: 1,
    amount_opened: 0,
    amount_opened_aggregated: 0,
    best_before_date: "2026-10-22",
    due_type: 1,
    is_aggregated_amount: false,
    value: null,
    product: {
      id: 10,
      name: "Кефир",
      description: null,
      product_group_id: null,
      active: true,
      location_id: 1,
      shopping_location_id: null,
      qu_id_purchase: 1,
      qu_id_stock: 1,
      qu_id_consume: 1,
      qu_id_price: 1,
      min_stock_amount: 0,
      default_best_before_days: 0,
      default_best_before_days_after_open: 0,
      default_best_before_days_after_freezing: 0,
      default_best_before_days_after_thawing: 0,
      picture_file_name: null,
      enable_tare_weight_handling: false,
      tare_weight: 0,
      not_check_stock_fulfillment_for_recipes: false,
      parent_product_id: null,
      calories: null,
      cumulate_min_stock_amount_of_sub_products: false,
      due_type: 1,
      quick_consume_amount: 1,
      quick_open_amount: 1,
      hide_on_stock_overview: false,
      default_stock_label_type: 0,
      should_not_be_frozen: false,
      treat_opened_as_out_of_stock: false,
      no_own_stock: false,
      default_consume_location_id: null,
      move_on_open: false,
      auto_reprint_stock_label: false,
      disable_open: false,
      default_purchase_price_type: 1,
      row_created_timestamp: TS,
      userfields: null,
    },
    ...overrides,
  };
}

function mealPlan(overrides: Partial<MealPlanEntry> = {}): MealPlanEntry {
  return {
    id: 1,
    day: "2026-10-23",
    type: "recipe",
    recipe_id: 5,
    recipe_servings: 2,
    note: null,
    product_id: null,
    product_amount: 0,
    product_qu_id: null,
    row_created_timestamp: TS,
    done: false,
    section_id: -1,
    ...overrides,
  };
}

function recipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 5,
    name: "Сырники",
    description: null,
    row_created_timestamp: TS,
    picture_file_name: null,
    base_servings: 4,
    desired_servings: 4,
    not_check_shoppinglist: false,
    type: "normal",
    product_id: null,
    ...overrides,
  };
}

const RECIPES: Recipe[] = [
  recipe(),
  // Internal meal-plan shadow recipe (negative id) must never become an event.
  recipe({ id: -200, name: "2026-42", base_servings: 1, type: "mealplan-shadow" }),
];

const SECTIONS: MealPlanSection[] = [
  { id: -1, name: null, sort_number: 1, row_created_timestamp: TS, time_info: null },
  { id: 2, name: "Ужин", sort_number: 2, row_created_timestamp: TS, time_info: "18:30" },
];

function input(overrides: Partial<Parameters<typeof buildCalendarEvents>[0]> = {}) {
  return {
    stock: [stockItem()],
    tasks: [task()],
    chores: [choreCurrent()],
    choreObjects: [choreObject()],
    batteries: [battery()],
    mealPlan: [mealPlan()],
    sections: SECTIONS,
    recipes: RECIPES,
    ...overrides,
  };
}

describe("buildCalendarEvents (CalendarService mirror)", () => {
  it("emits one event per source with the right day and target", () => {
    const events = buildCalendarEvents(input());
    expect(events.map((event) => event.source).sort()).toEqual([
      "battery",
      "chore",
      "mealplan",
      "product",
      "task",
    ]);
    const bySource = new Map(events.map((event) => [event.source, event]));
    expect(bySource.get("product")).toMatchObject({ day: "2026-10-22", time: null, title: "Кефир", target: { kind: "product", productId: 10 } });
    expect(bySource.get("task")).toMatchObject({ day: "2026-10-20", time: null, title: "Купить фильтр", target: { kind: "task" } });
    expect(bySource.get("chore")).toMatchObject({ day: "2026-10-19", time: null, title: "Вынести мусор", target: { kind: "chore", choreId: 1 } });
    expect(bySource.get("battery")).toMatchObject({ day: "2026-10-21", time: "12:00", title: "АА пульт", target: { kind: "battery", batteryId: 1 } });
    expect(bySource.get("mealplan")).toMatchObject({ day: "2026-10-23", time: null, title: "Сырники", target: { kind: "recipe", recipeId: 5 } });
  });

  it("keeps the time part for chores with track_date_only = 0", () => {
    const events = buildCalendarEvents(input({
      chores: [choreCurrent({ track_date_only: false })],
      choreObjects: [choreObject({ track_date_only: false })],
    }));
    expect(events.find((event) => event.source === "chore")).toMatchObject({ day: "2026-10-19", time: "18:30" });
  });

  it("skips zero-amount and never-due stock, done and undated tasks", () => {
    const events = buildCalendarEvents(input({
      stock: [stockItem({ amount: 0 }), stockItem({ product_id: 11, best_before_date: "2999-12-31", product: { ...stockItem().product, id: 11 } })],
      tasks: [task({ done: true, done_timestamp: TS }), task({ id: 2, due_date: null })],
    }));
    // Only the untouched sources (chore / battery / mealplan) remain.
    expect(events.map((event) => event.source).sort()).toEqual(["battery", "chore", "mealplan"]);
  });

  it("skips inactive chores/batteries and no-schedule sentinels", () => {
    const events = buildCalendarEvents(input({
      chores: [choreCurrent({ next_estimated_execution_time: "2999-12-31 23:59:59" })],
      choreObjects: [choreObject({ active: false })],
      batteries: [battery({ next_estimated_charge_time: null, battery: { ...battery().battery, active: false } })],
    }));
    // Only the untouched sources (product / task / mealplan) remain.
    expect(events.map((event) => event.source).sort()).toEqual(["mealplan", "product", "task"]);
  });

  it("prefixes meal-plan titles with the section name and takes time from time_info", () => {
    const events = buildCalendarEvents(input({
      mealPlan: [mealPlan({ section_id: 2 })],
      sections: SECTIONS,
    }));
    expect(events).toHaveLength(5);
    const meal = events.find((event) => event.source === "mealplan");
    expect(meal).toMatchObject({ title: "Ужин: Сырники", time: "18:30", day: "2026-10-23" });
  });

  it("maps note and product meal-plan entries and skips shadow recipes and empty notes", () => {
    const events = buildCalendarEvents(input({
      mealPlan: [
        mealPlan({ id: 2, type: "note", recipe_id: null, note: "Гости" }),
        mealPlan({ id: 3, type: "product", recipe_id: null, product_id: 10, product_amount: 1 }),
        mealPlan({ id: 4, type: "note", recipe_id: null, note: "" }),
        mealPlan({ id: 5, type: "recipe", recipe_id: -200 }),
      ],
    }));
    const meals = events.filter((event) => event.source === "mealplan");
    expect(meals).toHaveLength(2);
    expect(meals.find((event) => event.title === "Гости")?.target).toEqual({ kind: "mealplan" });
    expect(meals.find((event) => event.title === "Кефир")?.target).toEqual({ kind: "product", productId: 10 });
  });
});

describe("eventsByDay + compareCalendarEvents", () => {
  const timed = (id: string, time: string | null, title: string): CalendarEvent => ({
    id,
    source: "chore",
    day: "2026-10-19",
    time,
    title,
    target: { kind: "task" },
  });

  it("sorts timed events by time first, then all-day alphabetically", () => {
    const map = eventsByDay([
      timed("b", null, "Бета"),
      timed("late", "20:00", "Позднее"),
      timed("early", "08:15", "Раннее"),
      timed("a", null, "Альфа"),
    ]);
    expect(map.get("2026-10-19")?.map((event) => event.id)).toEqual(["early", "late", "a", "b"]);
  });

  it("compares cross-day by title only when both all-day", () => {
    expect(compareCalendarEvents(timed("x", null, "А"), timed("y", null, "Б"))).toBeLessThan(0);
    expect(compareCalendarEvents(timed("x", "09:00", "Я"), timed("y", null, "А"))).toBeLessThan(0);
  });

  it("groups by day", () => {
    const map = eventsByDay([timed("1", null, "Один"), { ...timed("2", null, "Два"), day: "2026-10-20" }]);
    expect(map.size).toBe(2);
  });
});

describe("sourceCounts", () => {
  it("counts per source and covers all five keys", () => {
    const counts = sourceCounts(buildCalendarEvents(input()));
    expect(CALENDAR_SOURCES).toHaveLength(5);
    expect(counts).toEqual({ product: 1, task: 1, chore: 1, battery: 1, mealplan: 1 });
  });
});

describe("monthMatrix", () => {
  it("builds a Monday-first 6×7 grid with adjacent-month padding", () => {
    // October 2026: the 1st is a Thursday → the grid starts on Mon Sep 28.
    const weeks = monthMatrix(2026, 9);
    expect(weeks).toHaveLength(6);
    for (const week of weeks) expect(week).toHaveLength(7);
    expect(weeks[0]?.[0]).toBe("2026-09-28");
    expect(weeks[0]?.[3]).toBe("2026-10-01");
    // 31 days + 3 leading + 5 trailing = 42 cells; the last Sunday is Nov 8.
    expect(weeks[5]?.[6]).toBe("2026-11-08");
  });

  it("starts exactly on the 1st when the month begins on Monday", () => {
    // June 2026 starts on a Monday.
    const weeks = monthMatrix(2026, 5);
    expect(weeks[0]?.[0]).toBe("2026-06-01");
    expect(weeks[5]?.[6]).toBe("2026-07-12");
  });

  it("isSameMonth filters padding days", () => {
    expect(isSameMonth("2026-10-14", 2026, 9)).toBe(true);
    expect(isSameMonth("2026-09-30", 2026, 9)).toBe(false);
    expect(isSameMonth("2026-11-01", 2026, 9)).toBe(false);
  });

  it("isoToday matches today's local date", () => {
    const now = new Date();
    const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    expect(isoToday()).toBe(expected);
  });
});
