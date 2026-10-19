"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { z } from "zod";
import {
  createObject,
  deleteObject,
  getObject,
  getObjects,
  setUserfieldValues,
  updateObject,
} from "@/lib/grocy/endpoints/objects";
import { pictureColumnValue, syncPictureFile, type PictureChange } from "@/lib/grocy/pictures";
import { translateGrocyError } from "@/lib/grocy/errors";
import { grocyKeys } from "@/lib/grocy/query-keys";
import {
  productBarcodeSchema,
  productSchema,
  quantityUnitConversionSchema,
} from "@/lib/grocy/schemas/product";

/** Master data CRUD (plans/003). Online-only: reference editing is rare and
 *  non-queued by design — an offline queue entry for a half-created product
 *  with barcodes/conversions would not be atomic. Errors surface as toasts. */

export interface ConversionRow {
  id: number;
  product_id: number | null;
  from_qu_id: number;
  to_qu_id: number;
  factor: number;
}

export function useProductConversions() {
  return useQuery({
    queryKey: ["grocy", "objects", "quantity_unit_conversions"],
    queryFn: () => getObjects("quantity_unit_conversions", z.array(quantityUnitConversionSchema)),
    staleTime: 60_000,
  });
}

export function useProductBarcodes() {
  return useQuery({
    queryKey: grocyKeys.productBarcodes,
    queryFn: () => getObjects("product_barcodes", z.array(productBarcodeSchema)),
    staleTime: 60_000,
  });
}

export interface ProductFormValues {
  id: number | null;
  name: string;
  barcode: string;
  productGroupId: string;
  locationId: string;
  quIdStock: string;
  quIdPurchase: string;
  quFactor: number;
  minStockAmount: number;
  defaultBestBeforeDays: number;
  calories: string;
  /** Custom field values (design.md §8.7), keyed by field name. */
  userfieldValues: Record<string, string> | null;
  /** Picture upload intent — the file is sent after the row is saved. */
  picture: PictureChange;
}

function useMasterInvalidation() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ["grocy"] });
}

/** Create/update a product and the purchase→stock conversion. */
export function useSaveProduct(conversions: ConversionRow[]) {
  const tCommon = useTranslations("common");
  const invalidate = useMasterInvalidation();

  return useMutation({
    mutationFn: async (values: ProductFormValues): Promise<number> => {
      const body: Record<string, unknown> = {
        name: values.name,
        qu_id_stock: Number(values.quIdStock),
        qu_id_purchase: Number(values.quIdPurchase),
        min_stock_amount: values.minStockAmount,
        default_best_before_days: values.defaultBestBeforeDays,
      };
      if (values.locationId !== "none") body.location_id = Number(values.locationId);
      if (values.productGroupId !== "none") body.product_group_id = Number(values.productGroupId);
      if (values.calories.length > 0) body.calories = Number(values.calories);
      const picture = pictureColumnValue(values.picture);
      if (picture !== undefined) body.picture_file_name = picture;

      let productId: number;
      if (values.id === null) {
        const created = await createObject("products", body);
        productId = created.created_object_id;
      } else {
        await updateObject("products", values.id, body);
        productId = values.id;
      }

      // Purchase → stock conversion (Grocy 4.x keeps factors in quantity_unit_conversions).
      const fromQu = Number(values.quIdPurchase);
      const toQu = Number(values.quIdStock);
      const existing = conversions.find(
        (conv) => conv.product_id === productId && conv.from_qu_id === fromQu && conv.to_qu_id === toQu,
      );
      if (fromQu !== toQu) {
        const convBody = { from_qu_id: fromQu, to_qu_id: toQu, product_id: productId, factor: values.quFactor };
        if (existing !== undefined) {
          await updateObject("quantity_unit_conversions", existing.id, convBody);
        } else {
          await createObject("quantity_unit_conversions", convBody);
        }
      } else if (existing !== undefined) {
        await deleteObject("quantity_unit_conversions", existing.id);
      }

      // First barcode: only set at creation (extra codes are managed in product details).
      if (values.id === null && values.barcode.trim().length > 0) {
        await createObject("product_barcodes", { product_id: productId, barcode: values.barcode.trim() });
      }

      // Custom fields (userfields) — sent via /userfields/products/{id}.
      if (values.userfieldValues !== null) {
        await setUserfieldValues("products", productId, values.userfieldValues);
      }

      // Picture file AFTER the row is saved (Grocy order: row → UploadFile).
      await syncPictureFile("productpictures", values.picture);

      return productId;
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export type SimpleEntityKind = "locations" | "shopping_locations" | "product_groups" | "quantity_units";

export interface SimpleEntityValues {
  id: number | null;
  name: string;
  namePlural: string;
  isFreezer: boolean;
}

export function useSaveSimpleEntity(entity: SimpleEntityKind) {
  const tCommon = useTranslations("common");
  const invalidate = useMasterInvalidation();

  return useMutation({
    mutationFn: async (values: SimpleEntityValues): Promise<void> => {
      const body: Record<string, unknown> = { name: values.name };
      if (entity === "quantity_units") {
        body.name_plural = values.namePlural.length > 0 ? values.namePlural : values.name;
      }
      if (entity === "locations") {
        body.is_freezer = values.isFreezer ? 1 : 0;
      }
      if (values.id === null) {
        await createObject(entity, body);
      } else {
        await updateObject(entity, values.id, body);
      }
    },
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteEntity(
  entity: "products" | "locations" | "shopping_locations" | "product_groups" | "quantity_units",
) {
  const tCommon = useTranslations("common");
  const invalidate = useMasterInvalidation();
  return useMutation({
    mutationFn: async (id: number) => deleteObject(entity, id),
    onSuccess: () => invalidate(),
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

/** Full product object (/objects/products/{id}) — carries embedded userfield
 *  values (design.md §8.7) which the nested /stock view lacks. */
export function useProductObject(productId: number) {
  return useQuery({
    queryKey: ["grocy", "objects", "products", productId],
    queryFn: () => getObject("products", productId, productSchema),
    staleTime: 60_000,
  });
}
