import { describe, expect, it } from "vitest";
import {
  buildIngredientRows,
  buildWeek,
  computeMissingForList,
  fillWeek,
  joinRecipeFulfillment,
  stockByProduct,
  stockInPositionQu,
} from "@/modules/recipes/recipes-logic";
import type { Product, QuantityUnitConversion } from "@/lib/grocy/schemas/product";
import type { Recipe, RecipeFulfillment, RecipePos } from "@/lib/grocy/schemas/recipes";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";

const TS = "2026-10-18 12:00:00";

function makeProduct(overrides: Partial<Product> & { id: number; qu_id_stock: number }): Product {
  return {
    name: `Product ${overrides.id}`,
    description: null,
    product_group_id: null,
    active: true,
    location_id: null,
    shopping_location_id: null,
    qu_id_purchase: overrides.qu_id_stock,
    qu_id_consume: null,
    qu_id_price: null,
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
    row_created_timestamp: TS,
    userfields: undefined,
    ...overrides,
  };
}

function makePos(overrides: Partial<RecipePos> & { id: number; product_id: number; qu_id: number }): RecipePos {
  return {
    recipe_id: 1,
    amount: 1,
    note: null,
    only_check_single_unit_in_stock: false,
    ingredient_group: null,
    not_check_stock_fulfillment: false,
    row_created_timestamp: TS,
    variable_amount: null,
    price_factor: 1,
    round_up: false,
    ...overrides,
  };
}

function makeRecipe(overrides: Partial<Recipe> = {}): Recipe {
  return {
    id: 1,
    name: "Recipe",
    description: null,
    row_created_timestamp: TS,
    picture_file_name: null,
    base_servings: 2,
    desired_servings: 2,
    not_check_shoppinglist: false,
    type: "normal",
    product_id: null,
    ...overrides,
  };
}

const conversions = (rows: Array<[number, number, number, number, number | null]>): QuantityUnitConversion[] =>
  rows.map(([id, from, to, factor, productId]) => ({
    id,
    from_qu_id: from,
    to_qu_id: to,
    factor,
    product_id: productId,
    row_created_timestamp: TS,
  }));

describe("stockInPositionQu", () => {
  it("returns the amount unchanged when units match", () => {
    const product = makeProduct({ id: 1, qu_id_stock: 3 });
    expect(stockInPositionQu(product, 2.5, 3, [])).toBe(2.5);
  });
  it("applies the conversion factor for the product", () => {
    const product = makeProduct({ id: 1, qu_id_stock: 3 });
    const rows = conversions([[10, 3, 5, 0.5, 1]]);
    expect(stockInPositionQu(product, 4, 5, rows)).toBe(2);
  });
  it("returns null without a matching conversion", () => {
    const product = makeProduct({ id: 1, qu_id_stock: 3 });
    expect(stockInPositionQu(product, 4, 5, [])).toBeNull();
  });
});

describe("buildIngredientRows", () => {
  const productA = makeProduct({ id: 1, qu_id_stock: 3 });
  const productB = makeProduct({ id: 2, qu_id_stock: 3 });
  const products = new Map([
    [1, productA],
    [2, productB],
  ]);

  it("scales needed amounts by desired servings", () => {
    const recipe = makeRecipe({ base_servings: 2, desired_servings: 6 });
    const positions = [makePos({ id: 10, product_id: 1, qu_id: 3, amount: 2 })];
    const rows = buildIngredientRows({
      recipe,
      positions,
      products,
      stockByProduct: new Map([[1, 3]]),
      conversions: [],
    });
    expect(rows[0]!.needed).toBe(6);
    expect(rows[0]!.willConsume).toBe(3);
    expect(rows[0]!.fulfilled).toBe(false);
  });

  it("consumes only the stocked amount when partially available", () => {
    const recipe = makeRecipe();
    const positions = [makePos({ id: 10, product_id: 1, qu_id: 3, amount: 5 })];
    const rows = buildIngredientRows({
      recipe,
      positions,
      products,
      stockByProduct: new Map([[1, 2]]),
      conversions: [],
    });
    expect(rows[0]!.willConsume).toBe(2);
    expect(rows[0]!.fulfilled).toBe(false);
  });

  it("treats taste-check positions as fulfilled and never consumed", () => {
    const recipe = makeRecipe();
    const positions = [makePos({ id: 10, product_id: 1, qu_id: 3, amount: 5, only_check_single_unit_in_stock: true })];
    const rows = buildIngredientRows({
      recipe,
      positions,
      products,
      stockByProduct: new Map([[1, 0]]),
      conversions: [],
    });
    expect(rows[0]!.willConsume).toBe(0);
    expect(rows[0]!.fulfilled).toBe(false); // less than a single unit in stock
    const rowsEnough = buildIngredientRows({
      recipe,
      positions,
      products,
      stockByProduct: new Map([[1, 1]]),
      conversions: [],
    });
    expect(rowsEnough[0]!.fulfilled).toBe(true);
  });

  it("marks unknown-conversion stock as fulfilled (honest UI) and consumes the full need", () => {
    const productC = makeProduct({ id: 3, qu_id_stock: 3 });
    const recipe = makeRecipe();
    const positions = [makePos({ id: 10, product_id: 3, qu_id: 7, amount: 1 })];
    const rows = buildIngredientRows({
      recipe,
      positions,
      products: new Map([[3, productC]]),
      stockByProduct: new Map([[3, 9]]),
      conversions: [],
    });
    expect(rows[0]!.stockInPosQu).toBeNull();
    expect(rows[0]!.fulfilled).toBe(true);
    expect(rows[0]!.willConsume).toBe(1);
  });

  it("ignores positions of other recipes and unknown products", () => {
    const recipe = makeRecipe({ id: 1 });
    const positions = [
      makePos({ id: 10, product_id: 1, qu_id: 3 }),
      makePos({ id: 11, product_id: 1, qu_id: 3, recipe_id: 2 }),
      makePos({ id: 12, product_id: 99, qu_id: 3 }),
    ];
    const rows = buildIngredientRows({
      recipe,
      positions,
      products,
      stockByProduct: new Map(),
      conversions: [],
    });
    expect(rows).toHaveLength(1);
    expect(rows[0]!.pos.id).toBe(10);
  });
});

describe("stockByProduct", () => {
  it("aggregates entries per product", () => {
    const entries = [
      { product_id: 1, amount: 1 },
      { product_id: 1, amount: 2.5 },
      { product_id: 2, amount: 3 },
    ] as CurrentStockItem[];
    const map = stockByProduct(entries);
    expect(map.get(1)).toBe(3.5);
    expect(map.get(2)).toBe(3);
    expect(map.get(3)).toBeUndefined();
  });
});

describe("computeMissingForList", () => {
  const productA = makeProduct({ id: 1, qu_id_stock: 3 });
  const productB = makeProduct({ id: 2, qu_id_stock: 3 });
  const recipe = makeRecipe();
  const rows = buildIngredientRows({
    recipe,
    positions: [
      makePos({ id: 10, product_id: 1, qu_id: 3, amount: 5 }),
      makePos({ id: 11, product_id: 2, qu_id: 3, amount: 1 }),
    ],
    products: new Map([
      [1, productA],
      [2, productB],
    ]),
    stockByProduct: new Map([
      [1, 2],
      [2, 4],
    ]),
    conversions: [],
  });

  const listItem = (overrides: Partial<ShoppingListItem> & { id: number }): ShoppingListItem => ({
    shopping_list_id: 1,
    product_id: null,
    note: null,
    amount: 1,
    qu_id: null,
    done: false,
    row_created_timestamp: TS,
    ...overrides,
  });

  it("computes missing amounts minus what is already on the list", () => {
    const items = [listItem({ id: 50, product_id: 1, amount: 1 })];
    const missing = computeMissingForList(rows, items, 1);
    // 5 needed - 2 stock - 1 already listed = 2; product B is covered.
    expect(missing).toEqual([{ productId: 1, productName: "Product 1", quId: 3, amount: 2 }]);
  });

  it("ignores rows on a different shopping list", () => {
    const items = [listItem({ id: 50, product_id: 1, amount: 1, shopping_list_id: 9 })];
    const missing = computeMissingForList(rows, items, 1);
    expect(missing[0]!.amount).toBe(3);
  });

  it("returns nothing when everything is stocked or listed", () => {
    const items = [listItem({ id: 50, product_id: 1, amount: 3 })];
    expect(computeMissingForList(rows, items, 1)).toEqual([]);
  });
});

describe("joinRecipeFulfillment", () => {
  const fulfillment = (recipeId: number, overrides: Partial<RecipeFulfillment> = {}): RecipeFulfillment => ({
    id: 1,
    recipe_id: recipeId,
    need_fulfilled: true,
    need_fulfilled_with_shopping_list: true,
    missing_products_count: 0,
    costs: 0,
    costs_per_serving: 0,
    calories: 0,
    due_score: 0,
    product_names_comma_separated: null,
    prices_incomplete: false,
    ...overrides,
  });

  it("drops internal mealplan recipes and sorts fulfilled first", () => {
    const recipes = [
      makeRecipe({ id: 3, name: "Паста", type: "normal" }),
      makeRecipe({ id: -5, name: "2026-10-12", type: "mealplan-day" }),
      makeRecipe({ id: 1, name: "Борщ", type: "normal" }),
    ];
    const fulfillments = [
      fulfillment(3, { need_fulfilled: false, missing_products_count: 2 }),
      fulfillment(1),
    ];
    const joined = joinRecipeFulfillment(recipes, fulfillments);
    expect(joined.map((item) => item.recipe.id)).toEqual([1, 3]);
    expect(joined[0]!.fulfillment?.need_fulfilled).toBe(true);
    expect(joined[1]!.fulfillment?.need_fulfilled).toBe(false);
  });

  it("breaks ties by due score then name", () => {
    const recipes = [
      makeRecipe({ id: 1, name: "Аа" }),
      makeRecipe({ id: 2, name: "Бб" }),
      makeRecipe({ id: 3, name: "Вв" }),
    ];
    const fulfillments = [
      fulfillment(1, { due_score: 0 }),
      fulfillment(2, { due_score: 5 }),
      fulfillment(3, { due_score: 5 }),
    ];
    const joined = joinRecipeFulfillment(recipes, fulfillments);
    expect(joined.map((item) => item.recipe.name)).toEqual(["Бб", "Вв", "Аа"]);
  });
});

describe("buildWeek / fillWeek", () => {
  it("builds a Monday-first week", () => {
    const week = buildWeek(0);
    expect(week.days).toHaveLength(7);
    const [monday] = week.days;
    const day = monday!.date;
    const parsed = new Date(day);
    expect(parsed.getDay()).toBe(1);
    expect(week.start).toBe(day);
  });

  it("shifts weeks by offset", () => {
    const current = buildWeek(0);
    const next = buildWeek(1);
    const diff = new Date(next.start).getTime() - new Date(current.start).getTime();
    expect(diff).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it("groups entries into day cells by section", () => {
    const week = buildWeek(0);
    const sections = [
      { id: 2, name: "Обед", sort_number: 20 },
      { id: 1, name: "Завтрак", sort_number: 10 },
    ];
    const entries = [
      { day: week.days[0]!.date, section_id: 2, id: 100 },
      { day: week.days[0]!.date, section_id: 1, id: 101 },
      { day: week.days[1]!.date, section_id: 2, id: 102 },
    ];
    const filled = fillWeek(week, entries, sections);
    expect(filled.days[0]!.entries.map((cell) => cell.sectionId)).toEqual([1, 2]);
    expect(filled.days[0]!.entries[1]!.entryIds).toEqual([100]);
    expect(filled.days[1]!.entries[1]!.entryIds).toEqual([102]);
    expect(filled.days[2]!.entries[0]!.entryIds).toEqual([]);
  });

  it("includes sections that only appear on entries", () => {
    const week = buildWeek(0);
    const filled = fillWeek(week, [{ day: week.start, section_id: 9, id: 1 }], []);
    expect(filled.days[0]!.entries.map((cell) => cell.sectionId)).toEqual([9]);
  });

  it("hides the -1 \"no section\" row unless entries actually use it", () => {
    const week = buildWeek(0);
    const sections = [
      { id: -1, name: null, sort_number: -1 },
      { id: 1, name: "Завтрак", sort_number: 10 },
    ];
    const hidden = fillWeek(week, [], sections);
    expect(hidden.days[0]!.entries.map((cell) => cell.sectionId)).toEqual([1]);
    // When used, it sorts by its sort_number (-1 → first), as in Grocy's own grid.
    const shown = fillWeek(week, [{ day: week.start, section_id: -1, id: 5 }], sections);
    expect(shown.days[0]!.entries.map((cell) => cell.sectionId)).toEqual([-1, 1]);
  });
});
