import type { BatteryCurrent, ChoreCurrent, ChoreObject, TaskObject } from "@/lib/grocy/schemas/household";
import type { MealPlanEntry, MealPlanSection, Recipe } from "@/lib/grocy/schemas/recipes";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";
import { isNeverSentinel } from "@/modules/household/household-logic";

/**
 * Calendar aggregation — client-side mirror of Grocy's CalendarService.GetEvents()
 * (verified against grocy master 2026-10): five event sources are merged into one
 * month view.
 *
 *  source     | filter                              | date/time
 *  -----------+-------------------------------------+------------------------------------------
 *  product    | stock amount > 0, bbd set           | best_before_date (all-day)
 *  task       | undone only, due_date set           | due_date (all-day)
 *  chore      | active chores only                  | next_estimated_execution_time
 *             |                                     | (all-day when track_date_only)
 *  battery    | active batteries only               | next_estimated_charge_time
 *  mealplan   | every entry (recipe/product/note)   | day + section time_info when set
 * History: the client-only «warranty» source (iteration #15) and the
 * all-dates «asset» source (iteration #17) were both removed by the person's
 * explicit call — custom-asset dates are NOT calendar events.
 *
 * Deviations from Grocy (documented in gotchas №30): 2999-12-31 "no schedule"
 * sentinels are dropped instead of becoming year-2999 events, and meal plan
 * entries pointing at internal shadow recipes (negative ids) are skipped.
 */

export const CALENDAR_SOURCES = ["product", "task", "chore", "battery", "mealplan"] as const;

export type CalendarSource = (typeof CALENDAR_SOURCES)[number];

/** Where an event click navigates (in-app targets, not Grocy's overview links). */
export type CalendarEventTarget =
  | { kind: "product"; productId: number }
  | { kind: "task" }
  | { kind: "chore"; choreId: number }
  | { kind: "battery"; batteryId: number }
  | { kind: "recipe"; recipeId: number }
  | { kind: "mealplan" };

export interface CalendarEvent {
  /** Stable key: `${source}:${rowId}`. */
  id: string;
  source: CalendarSource;
  /** ISO day, YYYY-MM-DD (Grocy's server-local dates — never timezone-shifted). */
  day: string;
  /** HH:MM for timed events (chores/batteries with time, meal plan sections with time_info); null = all-day. */
  time: string | null;
  title: string;
  target: CalendarEventTarget;
}

/** Grocy datetime strings are "YYYY-MM-DD HH:MM:SS" — split without Date math. */
function splitDateTime(value: string): { day: string; time: string | null } {
  const day = value.slice(0, 10);
  const time = value.length >= 16 ? value.slice(11, 16) : null;
  return { day, time };
}

export interface CalendarInput {
  stock: CurrentStockItem[];
  tasks: TaskObject[];
  chores: ChoreCurrent[];
  choreObjects: ChoreObject[];
  batteries: BatteryCurrent[];
  mealPlan: MealPlanEntry[];
  sections: MealPlanSection[];
  recipes: Recipe[];
}

export function buildCalendarEvents(input: CalendarInput): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  // 1) Stock due dates (CalendarService: amount > 0, one event per product).
  for (const item of input.stock) {
    if (item.amount <= 0 || item.best_before_date === null) continue;
    if (isNeverSentinel(item.best_before_date)) continue;
    events.push({
      id: `product:${item.product_id}`,
      source: "product",
      day: item.best_before_date,
      time: null,
      title: item.product.name,
      target: { kind: "product", productId: item.product_id },
    });
  }

  // 2) Tasks — undone with a due date only.
  for (const task of input.tasks) {
    if (task.done || task.due_date === null) continue;
    events.push({
      id: `task:${task.id}`,
      source: "task",
      day: task.due_date,
      time: null,
      title: task.name,
      target: { kind: "task" },
    });
  }

  // 3) Chores — active only, next execution; all-day when track_date_only.
  const activeChores = new Set(input.choreObjects.filter((object) => object.active).map((object) => object.id));
  for (const chore of input.chores) {
    if (!activeChores.has(chore.chore_id)) continue;
    if (chore.next_estimated_execution_time === null || isNeverSentinel(chore.next_estimated_execution_time)) continue;
    const { day, time } = splitDateTime(chore.next_estimated_execution_time);
    events.push({
      id: `chore:${chore.chore_id}`,
      source: "chore",
      day,
      time: chore.track_date_only ? null : time,
      title: chore.chore_name,
      target: { kind: "chore", choreId: chore.chore_id },
    });
  }

  // 4) Batteries — active only, next charge.
  for (const battery of input.batteries) {
    if (!battery.battery.active) continue;
    if (battery.next_estimated_charge_time === null || isNeverSentinel(battery.next_estimated_charge_time)) continue;
    const { day, time } = splitDateTime(battery.next_estimated_charge_time);
    events.push({
      id: `battery:${battery.battery_id}`,
      source: "battery",
      day,
      time,
      title: battery.battery.name,
      target: { kind: "battery", batteryId: battery.battery_id },
    });
  }

  // 5) Meal plan — recipe/product/note entries; section time_info makes them timed.
  const sectionById = new Map(input.sections.map((section) => [section.id, section]));
  const recipeNames = new Map(
    input.recipes.filter((recipe) => recipe.type === "normal").map((recipe) => [recipe.id, recipe.name]),
  );
  const productNames = new Map(input.stock.map((item) => [item.product_id, item.product.name]));
  for (const entry of input.mealPlan) {
    const section = sectionById.get(entry.section_id) ?? null;
    const timeInfo = section?.time_info;
    const time = timeInfo !== null && timeInfo !== undefined && timeInfo.length > 0 ? timeInfo.slice(0, 5) : null;
    let title: string | null = null;
    let target: CalendarEventTarget;
    if (entry.type === "recipe") {
      const name = entry.recipe_id !== null ? recipeNames.get(entry.recipe_id) : undefined;
      if (name === undefined) continue; // shadow/mealplan-internal recipe — skip.
      title = name;
      target = { kind: "recipe", recipeId: entry.recipe_id as number };
    } else if (entry.type === "product") {
      const name = entry.product_id !== null ? productNames.get(entry.product_id) : undefined;
      title = name ?? null;
      if (entry.product_id !== null) target = { kind: "product", productId: entry.product_id };
      else continue;
    } else {
      title = entry.note ?? "";
      target = { kind: "mealplan" };
    }
    if (title === null || title.length === 0) continue;
    const sectionPrefix = section !== null && section.name !== null && section.name.length > 0 ? `${section.name}: ` : "";
    events.push({
      id: `mealplan:${entry.id}`,
      source: "mealplan",
      day: entry.day,
      time,
      title: `${sectionPrefix}${title}`,
      target,
    });
  }

  return events;
}

/** Timed events first (by time), then all-day alphabetically — stable day columns. */
export function compareCalendarEvents(a: CalendarEvent, b: CalendarEvent): number {
  if (a.time !== null && b.time !== null && a.time !== b.time) return a.time < b.time ? -1 : 1;
  if (a.time !== null && b.time === null) return -1;
  if (a.time === null && b.time !== null) return 1;
  return a.title.localeCompare(b.title, "ru");
}

export function eventsByDay(events: readonly CalendarEvent[]): Map<string, CalendarEvent[]> {
  const map = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const list = map.get(event.day);
    if (list === undefined) map.set(event.day, [event]);
    else list.push(event);
  }
  for (const list of map.values()) list.sort(compareCalendarEvents);
  return map;
}

/** Per-source event counts (for the filter chips; counts only visible events). */
export function sourceCounts(events: readonly CalendarEvent[]): Record<CalendarSource, number> {
  const counts: Record<CalendarSource, number> = { product: 0, task: 0, chore: 0, battery: 0, mealplan: 0 };
  for (const event of events) counts[event.source] += 1;
  return counts;
}

function isoDayOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/**
 * Month matrix as 6 weeks × 7 ISO days, Monday-first (ru locale convention).
 * Includes leading/trailing days of adjacent months so the grid is complete.
 */
export function monthMatrix(year: number, month: number): string[][] {
  const first = new Date(year, month, 1);
  const weekday = (first.getDay() + 6) % 7; // Monday = 0
  const gridStart = new Date(year, month, 1 - weekday);
  const weeks: string[][] = [];
  for (let week = 0; week < 6; week += 1) {
    const days: string[] = [];
    for (let day = 0; day < 7; day += 1) {
      days.push(isoDayOf(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + week * 7 + day)));
    }
    weeks.push(days);
  }
  return weeks;
}

export function isSameMonth(isoDay: string, year: number, month: number): boolean {
  return Number(isoDay.slice(0, 4)) === year && Number(isoDay.slice(5, 7)) === month + 1;
}

export function isoToday(): string {
  return isoDayOf(new Date());
}
