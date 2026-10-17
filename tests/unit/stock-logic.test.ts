import { describe, expect, it } from "vitest";
import {
  DEFAULT_DUE_SOON_DAYS,
  computeDueStatus,
  daysUntil,
  filterStock,
  isNeverDue,
  mutationTotal,
  sortStock,
  type StockFilter,
} from "@/lib/stock-logic";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";

const TODAY = new Date("2026-10-17T10:00:00");

function iso(daysFromToday: number): string {
  const date = new Date(TODAY.getTime() + daysFromToday * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

describe("isNeverDue", () => {
  it("treats 1900-01-01 as never", () => {
    expect(isNeverDue("1900-01-01", 1)).toBe(true);
  });
  it("treats due_type 2 as never", () => {
    expect(isNeverDue("2026-10-18", 2)).toBe(true);
  });
  it("treats null as never", () => {
    expect(isNeverDue(null, 1)).toBe(true);
  });
  it("regular date is not never", () => {
    expect(isNeverDue("2027-01-01", 1)).toBe(false);
  });
});

describe("daysUntil", () => {
  it("zero for today", () => {
    expect(daysUntil("2026-10-17", TODAY)).toBe(0);
  });
  it("positive for future", () => {
    expect(daysUntil("2026-10-20", TODAY)).toBe(3);
  });
  it("negative for past", () => {
    expect(daysUntil("2026-10-15", TODAY)).toBe(-2);
  });
});

describe("computeDueStatus", () => {
  it("overdue for past dates", () => {
    expect(computeDueStatus("2026-10-16", 1, TODAY)).toBe("overdue");
  });
  it("due_soon within the window (inclusive)", () => {
    expect(computeDueStatus(iso(DEFAULT_DUE_SOON_DAYS), 1, TODAY)).toBe("due_soon");
    expect(computeDueStatus(iso(1), 1, TODAY)).toBe("due_soon");
  });
  it("ok beyond the window", () => {
    expect(computeDueStatus(iso(DEFAULT_DUE_SOON_DAYS + 1), 1, TODAY)).toBe("ok");
  });
  it("never for due_type 2 and 1900-01-01", () => {
    expect(computeDueStatus("1900-01-01", 1, TODAY)).toBe("never");
    expect(computeDueStatus("2027-01-01", 2, TODAY)).toBe("never");
  });
});

function makeItem(overrides: Partial<CurrentStockItem> & { product: CurrentStockItem["product"] }): CurrentStockItem {
  return {
    product_id: 1,
    amount: 1,
    amount_aggregated: 1,
    amount_opened: 0,
    amount_opened_aggregated: 0,
    best_before_date: "2027-01-01",
    due_type: 1,
    is_aggregated_amount: false,
    value: 1,
    ...overrides,
  };
}

const baseProduct = {
  id: 1,
  name: "Milk",
  description: null,
  product_group_id: 1,
  active: true,
  location_id: 2,
  shopping_location_id: null,
  qu_id_purchase: 2,
  qu_id_stock: 2,
  qu_id_consume: 2,
  qu_id_price: 2,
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
  due_type: 1 as const,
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
  default_purchase_price_type: null,
  row_created_timestamp: "2026-10-17 00:00:00",
  userfields: null,
};

const noFilter: StockFilter = { search: "", locationId: null, groupId: null, status: "all" };

describe("filterStock", () => {
  const items = [
    makeItem({ product: { ...baseProduct, name: "Milk" }, best_before_date: iso(-1) }),
    makeItem({ product: { ...baseProduct, id: 2, name: "Cheese", location_id: 4, product_group_id: 5 }, product_id: 2, best_before_date: iso(3) }),
    makeItem({ product: { ...baseProduct, id: 3, name: "Rice", min_stock_amount: 10 }, product_id: 3, amount: 2, best_before_date: null, due_type: 2 }),
    makeItem({ product: { ...baseProduct, id: 4, name: "Yogurt" }, product_id: 4, amount: 5, amount_opened: 1, best_before_date: iso(90) }),
  ];

  it("empty filter keeps everything", () => {
    expect(filterStock(items, noFilter, TODAY)).toHaveLength(4);
  });
  it("search matches case-insensitively", () => {
    expect(filterStock(items, { ...noFilter, search: "CHE" }, TODAY)).toHaveLength(1);
  });
  it("location filter", () => {
    expect(filterStock(items, { ...noFilter, locationId: 4 }, TODAY)).toHaveLength(1);
  });
  it("group filter", () => {
    expect(filterStock(items, { ...noFilter, groupId: 5 }, TODAY)).toHaveLength(1);
  });
  it("status filters: overdue / due_soon / below_min / opened", () => {
    expect(filterStock(items, { ...noFilter, status: "overdue" }, TODAY)).toHaveLength(1);
    expect(filterStock(items, { ...noFilter, status: "due_soon" }, TODAY)).toHaveLength(1);
    expect(filterStock(items, { ...noFilter, status: "below_min" }, TODAY)).toHaveLength(1);
    expect(filterStock(items, { ...noFilter, status: "opened" }, TODAY)).toHaveLength(1);
    expect(filterStock(items, { ...noFilter, status: "ok" }, TODAY)).toHaveLength(1);
  });
});

describe("sortStock", () => {
  const items = [
    makeItem({ product: { ...baseProduct, id: 2, name: "Beta" }, product_id: 2, best_before_date: iso(30) }),
    makeItem({ product: { ...baseProduct, id: 1, name: "Alpha" }, product_id: 1, best_before_date: null, due_type: 2 }),
    makeItem({ product: { ...baseProduct, id: 3, name: "Gamma" }, product_id: 3, amount: 0.5, best_before_date: iso(1) }),
  ];

  it("sorts by name", () => {
    expect(sortStock(items, "product", TODAY).map((i) => i.product.name)).toEqual(["Alpha", "Beta", "Gamma"]);
  });
  it("sorts by due date, never last", () => {
    expect(sortStock(items, "due", TODAY).map((i) => i.product.name)).toEqual(["Gamma", "Beta", "Alpha"]);
  });
  it("sorts by amount ascending with a name tiebreak", () => {
    expect(sortStock(items, "amount", TODAY).map((i) => i.product.name)).toEqual(["Gamma", "Alpha", "Beta"]);
  });
});

describe("mutationTotal", () => {
  it("purchase adds, consume subtracts", () => {
    expect(
      mutationTotal([
        { amount: 2, transaction_type: "purchase" },
        { amount: 1, transaction_type: "consume" },
      ]),
    ).toBe(1);
  });
  it("empty result is zero", () => {
    expect(mutationTotal([])).toBe(0);
  });
});
