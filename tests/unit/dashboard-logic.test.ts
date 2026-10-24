import { describe, expect, it } from "vitest";
import { dueTimeline, expensesByStores, stockValueByGroups, weeklyExpenses } from "@/modules/dashboard/dashboard-logic";
import type { StockLogEntry, CurrentStockItem } from "@/lib/grocy/schemas/stock";

function logEntry(overrides: Partial<StockLogEntry>): StockLogEntry {
  return {
    id: 1,
    product_id: 1,
    amount: 1,
    best_before_date: null,
    purchased_date: "2026-10-15",
    used_date: null,
    spoiled: false,
    stock_id: null,
    transaction_type: "purchase",
    price: 10,
    undone: false,
    undone_timestamp: null,
    opened_date: null,
    location_id: null,
    recipe_id: null,
    correlation_id: null,
    transaction_id: null,
    stock_row_id: null,
    shopping_location_id: null,
    user_id: null,
    row_created_timestamp: "2026-10-15 12:00:00",
    note: null,
    userfields: null,
    ...overrides,
  } as StockLogEntry;
}

const NOW = new Date(2026, 9, 19); // Monday 2026-10-19

describe("weeklyExpenses", () => {
  it("buckets purchases per ISO week, Monday-based, with zero weeks kept", () => {
    const entries = [
      logEntry({ id: 1, purchased_date: "2026-10-19", price: 100, amount: 1 }), // this week (Mon)
      logEntry({ id: 2, purchased_date: "2026-10-17", price: 50, amount: 2 }), // last week (Sat) = 100
      logEntry({ id: 3, purchased_date: "2026-10-17", price: 50, amount: 1, transaction_type: "consume" }), // not a purchase
      logEntry({ id: 4, purchased_date: "2026-10-16", price: 500, amount: 1, undone: true }), // undone — skipped
      logEntry({ id: 5, purchased_date: "2026-08-01", price: 999, amount: 1 }), // out of range
    ];
    const result = weeklyExpenses(entries, NOW, 4);
    expect(result).toHaveLength(4);
    expect(result[3]!.total).toBe(100); // current week
    expect(result[2]!.total).toBe(100); // last week
    expect(result[0]!.total).toBe(0);
    expect(result[1]!.total).toBe(0);
  });

  it("falls back to row_created_timestamp when purchased_date is null", () => {
    const entries = [logEntry({ purchased_date: null, row_created_timestamp: "2026-10-19 08:00:00", price: 7, amount: 3 })];
    const result = weeklyExpenses(entries, NOW, 2);
    expect(result[1]!.total).toBe(21);
  });
});

describe("expensesByStores", () => {
  const stores = [
    { id: 1, name: "Лента" },
    { id: 2, name: "Пятёрочка" },
  ];

  it("groups purchase totals per store, sorted desc, null bucket last by name", () => {
    const entries = [
      logEntry({ id: 1, purchased_date: "2026-10-19", price: 100, amount: 2, shopping_location_id: 1 }), // Лента 200
      logEntry({ id: 2, purchased_date: "2026-10-18", price: 50, amount: 1, shopping_location_id: 2 }), // Пятёрочка 50
      logEntry({ id: 3, purchased_date: "2026-10-17", price: 70, amount: 1, shopping_location_id: 1 }), // Лента +70 → 270
      logEntry({ id: 4, purchased_date: "2026-10-16", price: 30, amount: 1, shopping_location_id: null }), // без магазина 30
    ];
    const result = expensesByStores(entries, stores, NOW, 4);
    expect(result.map((row) => row.name)).toEqual(["Лента", "Пятёрочка", "—"]);
    expect(result[0]).toMatchObject({ storeId: 1, total: 270, count: 2 });
    expect(result[1]).toMatchObject({ storeId: 2, total: 50, count: 1 });
    expect(result[2]).toMatchObject({ storeId: null, total: 30, count: 1 });
  });

  it("skips non-purchases, undone rows, priceless rows and out-of-window dates", () => {
    const entries = [
      logEntry({ id: 1, purchased_date: "2026-10-19", price: 100, amount: 1, shopping_location_id: 1, transaction_type: "consume" }),
      logEntry({ id: 2, purchased_date: "2026-10-19", price: 100, amount: 1, shopping_location_id: 1, undone: true }),
      logEntry({ id: 3, purchased_date: "2026-10-19", price: null, amount: 1, shopping_location_id: 1 }),
      logEntry({ id: 4, purchased_date: "2026-08-01", price: 999, amount: 1, shopping_location_id: 1 }),
    ];
    expect(expensesByStores(entries, stores, NOW, 4)).toEqual([]);
  });

  it("unknown store ids fall back to #id, names resolve via the stores list", () => {
    const entries = [logEntry({ id: 1, purchased_date: "2026-10-19", price: 10, amount: 1, shopping_location_id: 7 })];
    const result = expensesByStores(entries, stores, NOW, 2);
    expect(result[0]!.name).toBe("#7");
  });
});

describe("dueTimeline", () => {
  const item = (best: string | null): CurrentStockItem =>
    ({
      product_id: 1,
      amount: 1,
      amount_aggregated: 1,
      amount_opened: 0,
      amount_opened_aggregated: 0,
      best_before_date: best,
      due_type: 1,
      is_aggregated_amount: 0,
      value: 1,
      product: {
        id: 1,
        name: "X",
        description: null,
        product_group_id: null,
        active: 1,
        location_id: null,
        shopping_location_id: null,
        qu_id_purchase: 3,
        qu_id_stock: 3,
        qu_id_consume: 3,
        qu_id_price: 3,
        min_stock_amount: 0,
        default_best_before_days: 0,
        default_best_before_days_after_open: 0,
        default_best_before_days_after_freezing: 0,
        default_best_before_days_after_thawing: 0,
        picture_file_name: null,
        enable_tare_weight_handling: 0,
        tare_weight: 0,
        not_check_stock_fulfillment_for_recipes: 0,
        parent_product_id: null,
        calories: null,
        cumulate_min_stock_amount_of_sub_products: 0,
        due_type: 1,
        quick_consume_amount: 1,
        quick_open_amount: 1,
        hide_on_stock_overview: 0,
        default_stock_label_type: 0,
        should_not_be_frozen: 0,
        treat_opened_as_out_of_stock: 0,
        no_own_stock: 0,
        default_consume_location_id: null,
        move_on_open: 0,
        auto_reprint_stock_label: 0,
        disable_open: 0,
        default_purchase_price_type: 0,
        row_created_timestamp: "2026-10-01 00:00:00",
        userfields: null,
      },
    }) as unknown as CurrentStockItem;

  it("counts items per day, marks today, ignores outside the window", () => {
    const stock = [
      item("2026-10-19"),
      item("2026-10-19"),
      item("2026-10-21"),
      item("2026-12-01"), // outside 14 days
      item(null),
    ];
    const result = dueTimeline(stock, NOW, 14);
    expect(result).toHaveLength(14);
    expect(result[0]!.count).toBe(2);
    expect(result[0]!.isToday).toBe(true);
    expect(result[2]!.count).toBe(1);
    expect(result.reduce((sum, day) => sum + day.count, 0)).toBe(3);
  });
});

describe("stockValueByGroups", () => {
  it("ranks groups by total value, ungrouped under —", () => {
    const stock = [
      { product_id: 1, value: 100, product: { product_group_id: 1 } },
      { product_id: 2, value: 50, product: { product_group_id: 2 } },
      { product_id: 3, value: 25, product: { product_group_id: 1 } },
      { product_id: 4, value: 10, product: { product_group_id: null } },
    ] as unknown as CurrentStockItem[];
    const groups = [
      { id: 1, name: "Фрукты", description: null, row_created_timestamp: "", active: true },
      { id: 2, name: "Молочное", description: null, row_created_timestamp: "", active: true },
    ] as unknown as Parameters<typeof stockValueByGroups>[1];
    const result = stockValueByGroups(stock, groups, 2);
    expect(result[0]!.name).toBe("Фрукты");
    expect(result[0]!.value).toBe(125);
    expect(result).toHaveLength(2); // top-2 cut drops the ungrouped row
  });
});
