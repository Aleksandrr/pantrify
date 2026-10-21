import { z } from "zod";
import { productSchema, storeSchema } from "./product";
import {
  boolIntSchema,
  dateTimeSchema,
  idSchema,
  nullableNumber,
  nullableString,
  transactionTypeSchema,
} from "./common";

/** Stock domain schemas (verified against demo 4.7.1). */

/** One row of the stock journal — also the actual mutation response body. */
export const stockLogEntrySchema = z.object({
  id: idSchema,
  product_id: idSchema,
  amount: z.number(),
  best_before_date: z.union([z.string(), z.null()]),
  purchased_date: z.union([z.string(), z.null()]),
  used_date: z.union([z.string(), z.null()]),
  spoiled: boolIntSchema,
  stock_id: z.union([z.string(), z.null()]),
  transaction_type: transactionTypeSchema,
  price: nullableNumber,
  undone: boolIntSchema,
  undone_timestamp: z.union([dateTimeSchema, z.null()]),
  opened_date: z.union([z.string(), z.null()]),
  location_id: nullableNumber,
  recipe_id: nullableNumber,
  correlation_id: z.union([z.number(), z.string(), z.null()]),
  transaction_id: z.union([z.string(), z.null()]),
  stock_row_id: nullableNumber,
  shopping_location_id: nullableNumber,
  user_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  note: nullableString,
});

export type StockLogEntry = z.infer<typeof stockLogEntrySchema>;

/** GET /stock item. */
export const currentStockItemSchema = z.object({
  product_id: idSchema,
  amount: z.number(),
  amount_aggregated: z.number(),
  amount_opened: z.number(),
  amount_opened_aggregated: z.number(),
  best_before_date: z.union([z.string(), z.null()]),
  due_type: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  is_aggregated_amount: boolIntSchema,
  value: nullableNumber,
  product: productSchema,
});

export type CurrentStockItem = z.infer<typeof currentStockItemSchema>;

/** GET /stock/products/{id}/entries and /stock/locations/{id}/entries items (verified live). */
const stockEntryBaseSchema = z.object({
  id: idSchema,
  product_id: idSchema,
  amount: z.number(),
  best_before_date: z.union([z.string(), z.null()]),
  purchased_date: z.union([z.string(), z.null()]),
  due_type: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullish(),
  price: nullableNumber,
  open: boolIntSchema,
  opened_date: z.union([z.string(), z.null()]),
  note: nullableString,
  row_created_timestamp: dateTimeSchema,
  location_id: idSchema,
  stock_id: z.union([z.string(), z.null()]).nullish(),
  shopping_location_id: nullableNumber.nullish(),
  priority: z.number().nullish(),
});

export const stockLocationEntrySchema = stockEntryBaseSchema;

export type StockLocationEntry = z.infer<typeof stockLocationEntrySchema>;

export const stockEntrySchema = stockEntryBaseSchema;

export type StockEntry = z.infer<typeof stockEntrySchema>;

/** GET /stock/products/{id} — enriched product view. */
export const stockProductSchema = z.object({
  product: productSchema,
  product_barcodes: z.array(z.unknown()),
  last_purchased: z.union([z.string(), z.null()]),
  last_used: z.union([z.string(), z.null()]),
  next_due_date: z.union([z.string(), z.null()]),
  last_price: nullableNumber,
  oldest_price: nullableNumber,
  avg_price: nullableNumber,
  current_price: nullableNumber,
  last_shopping_location_id: nullableNumber,
  default_shopping_location_id: nullableNumber,
  quantity_unit_stock: z.record(z.string(), z.unknown()),
  quantity_unit_price: z.record(z.string(), z.unknown()).nullable(),
  default_quantity_unit_purchase: z.record(z.string(), z.unknown()),
  default_quantity_unit_consume: z.record(z.string(), z.unknown()).nullable(),
  qu_conversion_factor_purchase_to_stock: z.number(),
  qu_conversion_factor_price_to_stock: z.number(),
  location: z.record(z.string(), z.unknown()).nullable(),
  default_consume_location: z.record(z.string(), z.unknown()).nullable(),
  average_shelf_life_days: z.number(),
  spoil_rate_percent: z.number(),
  is_aggregated_amount: boolIntSchema,
  has_childs: z.boolean(),
  stock_amount: z.number(),
  stock_amount_aggregated: z.number(),
  stock_amount_opened: z.number(),
  stock_amount_opened_aggregated: z.number(),
  stock_value: nullableNumber,
});

export type StockProduct = z.infer<typeof stockProductSchema>;

/** GET /stock/products/{id}/locations item. */
export const stockProductLocationSchema = z.object({
  product_id: idSchema,
  location_id: idSchema,
  location_name: z.string(),
  amount: z.number(),
});

export type StockProductLocation = z.infer<typeof stockProductLocationSchema>;

/** GET /stock/products/{id}/price-history item. */
export const priceHistoryEntrySchema = z.object({
  date: z.string(),
  price: nullableNumber,
  /** Live shape (demo 4.7.1): the FULL store object, not an id — the spec's
   *  store_id claim is wrong (gotchas №39). Null when no store was set. */
  shopping_location: z.union([storeSchema, z.null()]),
});

export type PriceHistoryEntry = z.infer<typeof priceHistoryEntrySchema>;

/** Volatile stock summary (GET /stock/volatile): 4 arrays only (spec lies about counts). */
export const volatileStockSchema = z.object({
  due_products: z.array(currentStockItemSchema),
  overdue_products: z.array(currentStockItemSchema),
  expired_products: z.array(currentStockItemSchema),
  missing_products: z.array(z.unknown()),
});

export type VolatileStock = z.infer<typeof volatileStockSchema>;

export interface VolatileCounts {
  due: number;
  overdue: number;
  expired: number;
  missing: number;
}

export function volatileCounts(stock: VolatileStock): VolatileCounts {
  return {
    due: stock.due_products.length,
    overdue: stock.overdue_products.length,
    expired: stock.expired_products.length,
    missing: stock.missing_products.length,
  };
}

/** Mutation result: array of journal entries (see docs/lib/grocy/gotchas.md #7). */
export const mutationResultSchema = z.array(stockLogEntrySchema);

export type MutationResult = z.infer<typeof mutationResultSchema>;

/** Extract the undoable transaction id from a mutation result. */
export function transactionIdOf(result: MutationResult): string | null {
  return result[0]?.transaction_id ?? null;
}

/** GET /stock/entry/{id}. */
export const stockEntryByIdSchema = stockEntrySchema;

/** External barcode lookup (GET /stock/barcodes/external-lookup/{barcode}). */
export const externalBarcodeLookupSchema = z.object({
  name: z.string().nullable().optional(),
  barcode: z.string().optional(),
  source: z.string().optional(),
});

export type ExternalBarcodeLookup = z.infer<typeof externalBarcodeLookupSchema>;
