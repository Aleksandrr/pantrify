import { describe, expect, it } from "vitest";
import type { Product, ProductGroup, QuantityUnit } from "@/lib/grocy/schemas/product";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";
import {
  buildItemViews,
  formatDbTimestamp,
  groupItems,
  itemsOfList,
  resolveShoppingRow,
  searchItems,
  shoppingTotals,
} from "@/modules/shopping/shopping-logic";

const products: Product[] = [
  {
    id: 3,
    name: "Chocolate",
    description: null,
    product_group_id: 1,
    qu_id_purchase: 3,
    qu_id_stock: 3,
    active: true,
    location_id: null,
    shopping_location_id: null,
    qu_id_consume: null,
    qu_id_price: null,
    calories: null,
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
    cumulate_min_stock_amount_of_sub_products: false,
    due_type: 1,
    quick_consume_amount: 1,
    quick_open_amount: null,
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
    row_created_timestamp: "2026-10-17 00:50:07",
    userfields: null,
  },
];

const quantityUnits: QuantityUnit[] = [
  { id: 3, name: "Piece", description: null, name_plural: null, plural_forms: null, row_created_timestamp: "2026-10-17 00:50:05", active: true },
  { id: 5, name: "Bottle", description: null, name_plural: null, plural_forms: null, row_created_timestamp: "2026-10-17 00:50:05", active: true },
];

const groups: ProductGroup[] = [
  { id: 1, name: "Sweets", description: null, row_created_timestamp: "2026-10-17 00:50:06", active: true },
  { id: 2, name: "Beverages", description: null, row_created_timestamp: "2026-10-17 00:50:06", active: true },
];

const items: ShoppingListItem[] = [
  { id: 1, shopping_list_id: 1, product_id: null, note: "Some good snacks", amount: 1, qu_id: null, done: false, row_created_timestamp: "2026-10-17 00:50:09" },
  { id: 2, shopping_list_id: 1, product_id: 3, note: "dark", amount: 2, qu_id: 3, done: false, row_created_timestamp: "2026-10-17 00:50:09" },
  { id: 3, shopping_list_id: 2, product_id: 3, note: null, amount: 5, qu_id: 3, done: true, row_created_timestamp: "2026-10-17 00:50:09" },
  { id: 4, shopping_list_id: 1, product_id: 20, note: null, amount: 1, qu_id: 5, done: true, row_created_timestamp: "2026-10-17 00:50:09" },
];

describe("shopping-logic", () => {
  it("itemsOfList filters by list id", () => {
    expect(itemsOfList(items, 1).map((item) => item.id)).toEqual([1, 2, 4]);
    expect(itemsOfList(items, 2).map((item) => item.id)).toEqual([3]);
  });

  it("buildItemViews resolves names, units and groups; falls back to note text", () => {
    const views = buildItemViews(itemsOfList(items, 1), products, quantityUnits);
    const noteView = views.find((view) => view.itemId === 1);
    expect(noteView?.name).toBe("Some good snacks");
    expect(noteView?.groupId).toBeNull();

    const chocolate = views.find((view) => view.itemId === 2);
    expect(chocolate?.name).toBe("Chocolate");
    expect(chocolate?.qu).toBe("Piece");
    expect(chocolate?.groupId).toBe(1);

    // Unknown product falls back to note text; unknown qu resolves via product's purchase unit.
    const unknown = views.find((view) => view.itemId === 4);
    expect(unknown?.name).toBe("");
    expect(unknown?.qu).toBe("Bottle");
  });

  it("searchItems matches name and note, case-insensitively", () => {
    const views = buildItemViews(itemsOfList(items, 1), products, quantityUnits);
    expect(searchItems(views, "choc")).toHaveLength(1);
    expect(searchItems(views, "SNACKS")).toHaveLength(1);
    expect(searchItems(views, "  ")).toHaveLength(3);
    expect(searchItems(views, "missing")).toHaveLength(0);
  });

  it("groupItems groups by product group, ungrouped last", () => {
    const views = buildItemViews(itemsOfList(items, 1), products, quantityUnits);
    const grouped = groupItems(views, groups);
    expect(grouped.map((group) => group.label)).toEqual(["Sweets", ""]);
    expect(grouped[0]?.items.map((view) => view.itemId)).toEqual([2]);
    expect(grouped[1]?.items.map((view) => view.itemId)).toEqual([1, 4]);
  });

  it("shoppingTotals counts total and done", () => {
    const views = buildItemViews(items, products, quantityUnits);
    expect(shoppingTotals(views)).toEqual({ total: 4, done: 2 });
  });

  it("resolveShoppingRow prefers non-done product rows on the same list", () => {
    expect(resolveShoppingRow(items, { listId: 1, productId: 3 })?.id).toBe(2);
    // List 2 only has a done row for product 3 — still resolvable.
    expect(resolveShoppingRow(items, { listId: 2, productId: 3 })?.id).toBe(3);
    // Product rows never match by note; free-text rows match by exact note.
    expect(resolveShoppingRow(items, { listId: 1, productId: null, note: "Some good snacks" })?.id).toBe(1);
    expect(resolveShoppingRow(items, { listId: 1, productId: null, note: "nope" })).toBeNull();
    expect(resolveShoppingRow(items, { listId: 1, productId: 999 })).toBeNull();
  });

  it("formatDbTimestamp renders Grocy's datetime format", () => {
    expect(formatDbTimestamp(new Date(2026, 9, 17, 6, 5, 4))).toBe("2026-10-17 06:05:04");
  });
});
