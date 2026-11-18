import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

/** Shared MSW node server; handlers are registered per test. */
export const server = setupServer();

/** Fixture-based handlers for the Grocy demo shape. */

export const stockFixture = [
  {
    product_id: 1,
    amount: 12,
    amount_aggregated: 12,
    amount_opened: 0,
    amount_opened_aggregated: 0,
    best_before_date: "2027-04-15",
    due_type: 1,
    is_aggregated_amount: 0,
    value: 7.68,
    product: {
      id: 1,
      name: "Cookies",
      description: null,
      product_group_id: 1,
      active: 1,
      location_id: 4,
      shopping_location_id: null,
      qu_id_purchase: 3,
      qu_id_stock: 3,
      qu_id_consume: 3,
      qu_id_price: 3,
      min_stock_amount: 8,
      default_best_before_days: 0,
      default_best_before_days_after_open: 0,
      default_best_before_days_after_freezing: 0,
      default_best_before_days_after_thawing: 0,
      picture_file_name: null,
      enable_tare_weight_handling: 0,
      tare_weight: 0,
      not_check_stock_fulfillment_for_recipes: 0,
      parent_product_id: null,
      calories: 123,
      cumulate_min_stock_amount_of_sub_products: 0,
      due_type: 1,
      quick_consume_amount: 1,
      quick_open_amount: 1,
      hide_on_stock_overview: 0,
      default_stock_label_type: 0,
      should_not_be_frozen: 0,
      treat_opened_as_out_of_stock: 1,
      no_own_stock: 0,
      default_consume_location_id: null,
      move_on_open: 0,
      auto_reprint_stock_label: 0,
      disable_open: 0,
      default_purchase_price_type: 1,
      row_created_timestamp: "2026-10-17 00:50:08",
      userfields: null,
    },
  },
];

export const volatileFixture = {
  due_products: [],
  overdue_products: [],
  expired_products: [],
  missing_products: [],
};

export const locationsFixture = [
  { id: 4, name: "Candy cupboard", description: null, row_created_timestamp: "2026-10-17 00:50:06", is_freezer: 0, active: 1 },
  { id: 2, name: "Fridge", description: null, row_created_timestamp: "2026-10-17 00:50:06", is_freezer: 0, active: 1 },
];

export const groupsFixture = [
  { id: 1, name: "Sweets", description: null, row_created_timestamp: "2026-10-17 00:50:06", active: 1 },
];

export const quantityUnitsFixture = [
  { id: 3, name: "Piece", description: null, name_plural: "Pieces", plural_forms: null, row_created_timestamp: "2026-10-17 00:50:05", active: 1 },
];

export const systemConfigFixture = {
  CURRENCY: "USD",
  LOCALE: "en",
  MODE: "demo",
};

/** Registers default happy-path handlers on a path prefix (default: /api/grocy). */
export function registerDefaultHandlers(origin = "http://localhost:3000"): void {
  server.use(
    http.get(`${origin}/api/grocy/stock`, () => HttpResponse.json(stockFixture)),
    http.get(`${origin}/api/grocy/stock/volatile`, () => HttpResponse.json(volatileFixture)),
    http.get(`${origin}/api/grocy/objects/locations`, () => HttpResponse.json(locationsFixture)),
    http.get(`${origin}/api/grocy/objects/product_groups`, () => HttpResponse.json(groupsFixture)),
    http.get(`${origin}/api/grocy/objects/quantity_units`, () => HttpResponse.json(quantityUnitsFixture)),
    http.get(`${origin}/api/grocy/system/config`, () => HttpResponse.json(systemConfigFixture)),
    http.get(`${origin}/api/grocy/user/settings`, () => HttpResponse.json({})),
    http.get(`${origin}/api/grocy/objects/shopping_locations`, () => HttpResponse.json([])),
    http.get(`${origin}/api/connection`, () =>
      HttpResponse.json({ connected: true, baseUrl: "https://demo.grocy.info", source: "env", hasKey: false }),
    ),
  );
}
