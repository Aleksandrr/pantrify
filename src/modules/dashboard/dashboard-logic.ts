import type { StockLogEntry, CurrentStockItem } from "@/lib/grocy/schemas/stock";
import type { ProductGroup } from "@/lib/grocy/schemas/product";

/**
 * Dashboard chart aggregations (iteration #13) — pure functions over cached
 * data, unit-tested in tests/unit/dashboard-logic.test.ts.
 */

export interface WeeklyExpense {
  /** ISO date of the week's Monday. */
  weekStart: string;
  label: string;
  total: number;
}

/** Sum of purchase prices per ISO week (Monday-based), last `weeks` weeks. */
export function weeklyExpenses(
  log: readonly StockLogEntry[],
  now: Date,
  weeks = 8,
  formatWeek: (monday: Date) => string = defaultWeekLabel,
): WeeklyExpense[] {
  const buckets = new Map<string, number>();
  const monday = startOfIsoWeek(now);
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const d = new Date(monday.getTime() - i * 7 * 24 * 60 * 60 * 1000);
    buckets.set(isoDay(d), 0);
  }
  const minWeek = new Date(monday.getTime() - (weeks - 1) * 7 * 24 * 60 * 60 * 1000);
  for (const entry of log) {
    if (entry.transaction_type !== "purchase" || entry.undone || entry.price === null) continue;
    const day = entry.purchased_date ?? entry.row_created_timestamp.slice(0, 10);
    const date = new Date(`${day}T00:00:00`);
    if (Number.isNaN(date.getTime()) || date < minWeek) continue;
    const key = isoDay(startOfIsoWeek(date));
    if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + entry.price * entry.amount);
  }
  return [...buckets.entries()].map(([weekStart, total]) => ({
    weekStart,
    label: formatWeek(new Date(`${weekStart}T00:00:00`)),
    total,
  }));
}

export interface StoreExpense {
  /** Shopping location id; null — purchases recorded without a store. */
  storeId: number | null;
  name: string;
  total: number;
  count: number;
}

/**
 * Purchase expenses grouped by store over the SAME window as weeklyExpenses
 * (iteration #39): purchase rows with a price, undone skipped, the last
 * `weeks` ISO weeks. Sorted by total desc — the dashboard widget's breakdown
 * order. Unknown store ids fall back to «#id» (a store deleted server-side).
 */
export function expensesByStores(
  log: readonly StockLogEntry[],
  stores: readonly { id: number; name: string }[],
  now: Date,
  weeks = 8,
  noStoreName = "—",
): StoreExpense[] {
  const storeName = new Map<number, string>();
  for (const store of stores) storeName.set(store.id, store.name);
  const monday = startOfIsoWeek(now);
  const minWeek = new Date(monday.getTime() - (weeks - 1) * 7 * 24 * 60 * 60 * 1000);
  const totals = new Map<number | null, { total: number; count: number }>();
  for (const entry of log) {
    if (entry.transaction_type !== "purchase" || entry.undone || entry.price === null) continue;
    const day = entry.purchased_date ?? entry.row_created_timestamp.slice(0, 10);
    const date = new Date(`${day}T00:00:00`);
    if (Number.isNaN(date.getTime()) || date < minWeek) continue;
    const bucket = totals.get(entry.shopping_location_id) ?? { total: 0, count: 0 };
    bucket.total += entry.price * entry.amount;
    bucket.count += 1;
    totals.set(entry.shopping_location_id, bucket);
  }
  return [...totals.entries()]
    .map(([storeId, { total, count }]) => ({
      storeId,
      name: storeId === null ? noStoreName : (storeName.get(storeId) ?? `#${storeId}`),
      total,
      count,
    }))
    .sort((a, b) => b.total - a.total);
}

function startOfIsoWeek(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d;
}

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function defaultWeekLabel(monday: Date): string {
  return `${String(monday.getDate()).padStart(2, "0")}.${String(monday.getMonth() + 1).padStart(2, "0")}`;
}

export interface DueDay {
  day: string;
  count: number;
  isToday: boolean;
}

/** Stock items reaching their best-before date over the next `days` days. */
export function dueTimeline(stock: readonly CurrentStockItem[], now: Date, days = 14): DueDay[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const counts = new Map<string, number>();
  for (let i = 0; i < days; i += 1) {
    const d = new Date(today.getTime() + i * 24 * 60 * 60 * 1000);
    counts.set(isoDay(d), 0);
  }
  for (const item of stock) {
    if (item.best_before_date === null || item.amount <= 0) continue;
    if (!counts.has(item.best_before_date)) continue;
    counts.set(item.best_before_date, (counts.get(item.best_before_date) ?? 0) + 1);
  }
  const todayIso = isoDay(today);
  return [...counts.entries()].map(([day, count]) => ({
    day,
    count,
    isToday: day === todayIso,
  }));
}

export interface GroupValue {
  name: string;
  value: number;
}

/** Stock value per product group, top `limit` by value. */
export function stockValueByGroups(
  stock: readonly CurrentStockItem[],
  groups: readonly ProductGroup[],
  limit = 5,
): GroupValue[] {
  const groupName = new Map<number, string>();
  for (const group of groups) groupName.set(group.id, group.name);

  const totals = new Map<string, number>();
  for (const item of stock) {
    const groupId = item.product.product_group_id;
    const name = groupId !== null ? groupName.get(groupId) : undefined;
    const key = name !== undefined && name.length > 0 ? name : "—";
    totals.set(key, (totals.get(key) ?? 0) + (item.value ?? 0));
  }
  return [...totals.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
}
