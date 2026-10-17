/**
 * Demo-shaped product rows for shopping tests (see docs/lib/grocy/fixtures).
 * Wire format: booleans arrive as 0/1 ints (boolIntSchema input), typed via
 * z.input to keep compile-time checks without breaking runtime parsing.
 */
import type { productSchema } from "@/lib/grocy/schemas/product";
import type { z } from "zod";

export type ProductWire = z.input<typeof productSchema>;

export const productsFixture: ProductWire[] = [
  {
    id: 3,
    name: "Chocolate",
    description: null,
    product_group_id: 1,
    active: 1,
    location_id: null,
    shopping_location_id: null,
    qu_id_purchase: 3,
    qu_id_stock: 3,
    qu_id_consume: null,
    qu_id_price: null,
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
    quick_open_amount: null,
    hide_on_stock_overview: 0,
    default_stock_label_type: 0,
    should_not_be_frozen: 0,
    treat_opened_as_out_of_stock: 0,
    no_own_stock: 0,
    default_consume_location_id: null,
    move_on_open: 0,
    auto_reprint_stock_label: 0,
    disable_open: 0,
    default_purchase_price_type: null,
    row_created_timestamp: "2026-10-17 00:50:07",
    userfields: null,
  },
];
