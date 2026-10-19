import type { CurrentStockItem } from "@/lib/grocy";

/** Pure stock business logic — unit tested in tests/unit/stock-logic.test.ts. */

export type DueStatus = "ok" | "due_soon" | "overdue" | "never";

export const DEFAULT_DUE_SOON_DAYS = 5;

/** Grocy "no due date" markers: 1900-01-01 and due_type 2. */
export function isNeverDue(bestBeforeDate: string | null, dueType: number): boolean {
  if (dueType === 2) return true;
  return bestBeforeDate === null || bestBeforeDate === "1900-01-01";
}

export function daysUntil(isoDate: string, today: Date): number {
  const due = new Date(`${isoDate}T00:00:00`);
  const todayMidnight = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - todayMidnight.getTime()) / (24 * 60 * 60 * 1000));
}

export function computeDueStatus(
  bestBeforeDate: string | null,
  dueType: number,
  today: Date,
  dueSoonDays: number = DEFAULT_DUE_SOON_DAYS,
): DueStatus {
  if (isNeverDue(bestBeforeDate, dueType)) return "never";
  if (bestBeforeDate === null) return "never";
  const days = daysUntil(bestBeforeDate, today);
  if (days < 0) return "overdue";
  if (days <= dueSoonDays) return "due_soon";
  return "ok";
}

export function dueStatusOfItem(item: CurrentStockItem, today: Date, dueSoonDays: number = DEFAULT_DUE_SOON_DAYS): DueStatus {
  return computeDueStatus(item.best_before_date, item.due_type, today, dueSoonDays);
}

export type StockFilterStatus = "all" | "ok" | "due_soon" | "overdue" | "below_min" | "opened";

export interface StockFilter {
  search: string;
  locationId: number | null;
  groupId: number | null;
  status: StockFilterStatus;
}

export type StockSort = "product" | "due" | "amount";

export function filterStock(
  items: CurrentStockItem[],
  filter: StockFilter,
  today: Date,
  dueSoonDays: number = DEFAULT_DUE_SOON_DAYS,
): CurrentStockItem[] {
  const search = filter.search.trim().toLowerCase();
  return items.filter((item) => {
    if (search.length > 0 && !item.product.name.toLowerCase().includes(search)) return false;
    if (filter.locationId !== null && item.product.location_id !== filter.locationId) return false;
    if (filter.groupId !== null && item.product.product_group_id !== filter.groupId) return false;
    switch (filter.status) {
      case "ok":
        return dueStatusOfItem(item, today, dueSoonDays) === "ok";
      case "due_soon":
        return dueStatusOfItem(item, today, dueSoonDays) === "due_soon";
      case "overdue":
        return dueStatusOfItem(item, today, dueSoonDays) === "overdue";
      case "below_min":
        return item.amount < item.product.min_stock_amount;
      case "opened":
        return item.amount_opened > 0;
      case "all":
      default:
        return true;
    }
  });
}

export function sortStock(items: CurrentStockItem[], sort: StockSort, today: Date): CurrentStockItem[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (sort) {
      case "due": {
        const aNever = isNeverDue(a.best_before_date, a.due_type);
        const bNever = isNeverDue(b.best_before_date, b.due_type);
        if (aNever && bNever) return a.product.name.localeCompare(b.product.name);
        if (aNever) return 1;
        if (bNever) return -1;
        return (a.best_before_date ?? "").localeCompare(b.best_before_date ?? "");
      }
      case "amount":
        return a.amount - b.amount || a.product.name.localeCompare(b.product.name);
      case "product":
      default:
        return a.product.name.localeCompare(b.product.name);
    }
  });
  void today;
  return copy;
}

/** Aggregate a mutation's diff for the undo toast: signed total per product. */
export function mutationTotal(entries: ReadonlyArray<{ amount: number; transaction_type: string }>): number {
  return entries.reduce((sum, entry) => {
    switch (entry.transaction_type) {
      case "purchase":
      case "self-production":
      case "stock-edit-new":
        return sum + entry.amount;
      case "consume":
        return sum - entry.amount;
      default:
        return sum + entry.amount;
    }
  }, 0);
}
