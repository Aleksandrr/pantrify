import { z } from "zod";
import { grocyRequest } from "../client";
import { mutationResultSchema, stockProductSchema } from "../schemas/stock";
import {
  type AddStockInput,
  type ConsumeStockInput,
  type InventoryStockInput,
  type OpenStockInput,
  type TransferStockInput,
  addStockInputSchema,
  consumeStockInputSchema,
  inventoryStockInputSchema,
  openStockInputSchema,
  transferStockInputSchema,
} from "./stock";

/** Stock "by-barcode" operations (6) — used by the scanner. */

/** GET /stock/products/by-barcode/{barcode} — enriched product for a barcode. */
export function getStockProductByBarcode(barcode: string): Promise<z.infer<typeof stockProductSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode], stockProductSchema);
}

export function addStockByBarcode(
  barcode: string,
  input: AddStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode, "add"], mutationResultSchema, {
    method: "POST",
    body: addStockInputSchema.parse(input),
  });
}

export function consumeStockByBarcode(
  barcode: string,
  input: ConsumeStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode, "consume"], mutationResultSchema, {
    method: "POST",
    body: consumeStockInputSchema.parse(input),
  });
}

export function inventoryStockByBarcode(
  barcode: string,
  input: InventoryStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode, "inventory"], mutationResultSchema, {
    method: "POST",
    body: inventoryStockInputSchema.parse(input),
  });
}

export function openStockByBarcode(
  barcode: string,
  input: OpenStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode, "open"], mutationResultSchema, {
    method: "POST",
    body: openStockInputSchema.parse(input),
  });
}

export function transferStockByBarcode(
  barcode: string,
  input: TransferStockInput,
): Promise<z.infer<typeof mutationResultSchema>> {
  return grocyRequest(["stock", "products", "by-barcode", barcode, "transfer"], mutationResultSchema, {
    method: "POST",
    body: transferStockInputSchema.parse(input),
  });
}
