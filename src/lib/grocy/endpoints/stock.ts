import { z } from "zod";
import { grocyRequest } from "../client";
import { isoDateSchema } from "../schemas/common";
import {
  currentStockItemSchema,
  externalBarcodeLookupSchema,
  mutationResultSchema,
  priceHistoryEntrySchema,
  stockEntrySchema,
  stockLocationEntrySchema,
  stockProductLocationSchema,
  stockProductSchema,
  volatileStockSchema,
} from "../schemas/stock";

/** Stock domain (19 operations, incl. entry editing and label printing). */

export const addStockInputSchema = z.object({
  amount: z.number().positive(),
  best_before_date: isoDateSchema.optional(),
  price: z.number().min(0).optional(),
  store_id: z.number().int().positive().optional(),
  location_id: z.number().int().positive().optional(),
  note: z.string().max(500).optional(),
  purchased_date: isoDateSchema.optional(),
});

export type AddStockInput = z.infer<typeof addStockInputSchema>;

export const consumeStockInputSchema = z.object({
  amount: z.number().positive(),
  spoiled: z.boolean().optional(),
  location_id: z.number().int().positive().optional(),
  exact_due_date: isoDateSchema.optional(),
});

export type ConsumeStockInput = z.infer<typeof consumeStockInputSchema>;

export const inventoryStockInputSchema = z.object({
  new_amount: z.number().min(0),
  best_before_date: isoDateSchema.optional(),
  store_id: z.number().int().positive().optional(),
  location_id: z.number().int().positive().optional(),
  price: z.number().min(0).optional(),
});

export type InventoryStockInput = z.infer<typeof inventoryStockInputSchema>;

export const openStockInputSchema = z.object({
  amount: z.number().positive().optional(),
  location_id: z.number().int().positive().optional(),
});

export type OpenStockInput = z.infer<typeof openStockInputSchema>;

export const transferStockInputSchema = z.object({
  amount: z.number().positive(),
  to_location_id: z.number().int().positive(),
  from_location_id: z.number().int().positive().optional(),
});

export type TransferStockInput = z.infer<typeof transferStockInputSchema>;

export const updateStockEntryInputSchema = z.object({
  note: z.string().max(500).optional(),
  best_before_date: isoDateSchema.optional(),
});

export type UpdateStockEntryInput = z.infer<typeof updateStockEntryInputSchema>;

/** GET /stock — current stock with nested products. */
export function getStock(): Promise<z.infer<typeof currentStockItemSchema>[]> {
  return grocyRequest(["stock"], z.array(currentStockItemSchema));
}

/** GET /stock/volatile — due/overdue/expired/missing summary. */
export function getVolatileStock(): Promise<z.infer<typeof volatileStockSchema>> {
  return grocyRequest(["stock", "volatile"], volatileStockSchema);
}

/** GET /stock/products/{productId} — enriched product view. */
export function getStockProduct(productId: number): Promise<z.infer<typeof stockProductSchema>> {
  return grocyRequest(["stock", "products", productId], stockProductSchema);
}

/** GET /stock/products/{productId}/entries — stock entries (batches). */
export function getStockProductEntries(productId: number): Promise<z.infer<typeof stockEntrySchema>[]> {
  return grocyRequest(["stock", "products", productId, "entries"], z.array(stockEntrySchema));
}

/** GET /stock/products/{productId}/locations — amounts per location. */
export function getStockProductLocations(productId: number): Promise<z.infer<typeof stockProductLocationSchema>[]> {
  return grocyRequest(["stock", "products", productId, "locations"], z.array(stockProductLocationSchema));
}

/** GET /stock/products/{productId}/price-history. */
export function getPriceHistory(productId: number): Promise<z.infer<typeof priceHistoryEntrySchema>[]> {
  return grocyRequest(["stock", "products", productId, "price-history"], z.array(priceHistoryEntrySchema));
}

/** POST /stock/products/{productId}/add. */
export function addStock(productId: number, input: AddStockInput): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", productId, "add"], mutationResultSchema, {
    method: "POST",
    body: addStockInputSchema.parse(input),
  });
}

/** POST /stock/products/{productId}/consume. */
export function consumeStock(
  productId: number,
  input: ConsumeStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", productId, "consume"], mutationResultSchema, {
    method: "POST",
    body: consumeStockInputSchema.parse(input),
  });
}

/** POST /stock/products/{productId}/inventory. */
export function inventoryStock(
  productId: number,
  input: InventoryStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", productId, "inventory"], mutationResultSchema, {
    method: "POST",
    body: inventoryStockInputSchema.parse(input),
  });
}

/** POST /stock/products/{productId}/open. */
export function openStock(productId: number, input: OpenStockInput): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", productId, "open"], mutationResultSchema, {
    method: "POST",
    body: openStockInputSchema.parse(input),
  });
}

/** POST /stock/products/{productId}/transfer. */
export function transferStock(
  productId: number,
  input: TransferStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", productId, "transfer"], mutationResultSchema, {
    method: "POST",
    body: transferStockInputSchema.parse(input),
  });
}

/** POST /stock/products/{productIdToKeep}/merge/{productIdToRemove}. */
export function mergeProducts(productIdToKeep: number, productIdToRemove: number): Promise<undefined> {
  return grocyRequest(["stock", "products", productIdToKeep, "merge", productIdToRemove], z.undefined(), {
    method: "POST",
  });
}

/** POST /stock/products/{productId}/copy. The live API returns the created id
 *  as a STRING (PHP loose typing — gotchas №40), so coerce, don't assume. */
export function copyProduct(productId: number): Promise<{ created_object_id: number }> {
  return grocyRequest(["stock", "products", productId, "copy"], z.object({ created_object_id: z.coerce.number() }), {
    method: "POST",
  });
}

const printResultSchema = z.looseObject({ result: z.string().optional() });

export type PrintResult = z.infer<typeof printResultSchema>;

/** GET /stock/products/{productId}/printlabel. */
export function printProductLabel(productId: number): Promise<PrintResult> {
  return grocyRequest(["stock", "products", productId, "printlabel"], printResultSchema);
}

/** GET /stock/locations/{locationId}/entries. */
export function getStockLocationEntries(locationId: number): Promise<z.infer<typeof stockLocationEntrySchema>[]> {
  return grocyRequest(["stock", "locations", locationId, "entries"], z.array(stockLocationEntrySchema));
}

/** GET /stock/entry/{entryId}. */
export function getStockEntryById(entryId: number): Promise<z.infer<typeof stockEntrySchema>> {
  return grocyRequest(["stock", "entry", entryId], stockEntrySchema);
}

/** PUT /stock/entry/{entryId} — edit note / due date. */
export function updateStockEntry(
  entryId: number,
  input: UpdateStockEntryInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "entry", entryId], mutationResultSchema, {
    method: "PUT",
    body: updateStockEntryInputSchema.parse(input),
  });
}

/** GET /stock/entry/{entryId}/printlabel. */
export function printStockEntryLabel(entryId: number): Promise<PrintResult> {
  return grocyRequest(["stock", "entry", entryId, "printlabel"], printResultSchema);
}

/** GET /stock/barcodes/external-lookup/{barcode} (Open Food Facts plugin). */
export function lookupExternalBarcode(
  barcode: string,
  options: { addToShoppingList?: boolean } = {},
): Promise<z.infer<typeof externalBarcodeLookupSchema>> {
  return grocyRequest(["stock", "barcodes", "external-lookup", barcode], externalBarcodeLookupSchema, {
    query: { "add-to-shoppinglist": options.addToShoppingList ? 1 : undefined },
  });
}
