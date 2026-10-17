import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableIsoDate, nullableNumber, nullableString } from "./common";

/** Master data entities (verified against demo 4.7.1 /api/objects/*). */

export const quantityUnitSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  name_plural: nullableString,
  plural_forms: nullableString,
  row_created_timestamp: dateTimeSchema,
  active: boolIntSchema,
});

export type QuantityUnit = z.infer<typeof quantityUnitSchema>;

export const locationSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
  is_freezer: boolIntSchema,
  active: boolIntSchema,
});

export type Location = z.infer<typeof locationSchema>;

export const productGroupSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
  active: boolIntSchema,
});

export type ProductGroup = z.infer<typeof productGroupSchema>;

export const storeSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
  active: boolIntSchema,
});

export type Store = z.infer<typeof storeSchema>;

export const productBarcodeSchema = z.object({
  id: idSchema,
  product_id: idSchema,
  barcode: z.string(),
  qu_id: nullableNumber,
  amount: nullableNumber,
  shopping_location_id: nullableNumber,
  last_price: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  note: nullableString,
});

export type ProductBarcode = z.infer<typeof productBarcodeSchema>;

export const productSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  product_group_id: nullableNumber,
  active: boolIntSchema,
  location_id: nullableNumber,
  shopping_location_id: nullableNumber,
  qu_id_purchase: idSchema,
  qu_id_stock: idSchema,
  qu_id_consume: nullableNumber,
  qu_id_price: nullableNumber,
  min_stock_amount: z.number(),
  default_best_before_days: z.number(),
  default_best_before_days_after_open: z.number(),
  default_best_before_days_after_freezing: z.number(),
  default_best_before_days_after_thawing: z.number(),
  picture_file_name: nullableString,
  enable_tare_weight_handling: boolIntSchema,
  tare_weight: z.number(),
  not_check_stock_fulfillment_for_recipes: boolIntSchema,
  parent_product_id: nullableNumber,
  calories: nullableNumber,
  cumulate_min_stock_amount_of_sub_products: boolIntSchema,
  due_type: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  quick_consume_amount: z.number(),
  quick_open_amount: nullableNumber,
  hide_on_stock_overview: boolIntSchema,
  default_stock_label_type: z.number(),
  should_not_be_frozen: boolIntSchema,
  treat_opened_as_out_of_stock: boolIntSchema,
  no_own_stock: boolIntSchema,
  default_consume_location_id: nullableNumber,
  move_on_open: boolIntSchema,
  auto_reprint_stock_label: boolIntSchema,
  disable_open: boolIntSchema,
  default_purchase_price_type: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullish(),
});

export type Product = z.infer<typeof productSchema>;

export const quantityUnitConversionSchema = z.object({
  id: idSchema,
  from_qu_id: idSchema,
  to_qu_id: idSchema,
  factor: z.number(),
  product_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
});

export type QuantityUnitConversion = z.infer<typeof quantityUnitConversionSchema>;

/** Body for generic object create/update (subset of fields; unknown keys rejected by Grocy itself). */
export const productInputSchema = z.object({
  name: z.string().min(1),
  qu_id_stock: idSchema,
  qu_id_purchase: idSchema,
  location_id: idSchema.nullable().optional(),
  product_group_id: idSchema.nullable().optional(),
  min_stock_amount: z.number().min(0).optional(),
  calories: z.number().min(0).nullable().optional(),
  description: z.string().nullable().optional(),
  active: z.boolean().optional(),
});

export type ProductInput = z.infer<typeof productInputSchema>;

export const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
export const optionalIsoDate = z.union([z.string().regex(dateRegex), z.null()]).optional();
export const maybeIsoDate = nullableIsoDate;
