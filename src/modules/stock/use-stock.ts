"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  type AddStockInput,
  type ConsumeStockInput,
  type InventoryStockInput,
  type OpenStockInput,
  type TransferStockInput,
  addStock,
  consumeStock,
  getLocations,
  getProductGroups,
  getProducts,
  getQuantityUnits,
  getStock,
  getStockLog,
  getStockProduct,
  getStockProductEntries,
  getStores,
  getSystemConfig,
  getVolatileStock,
  inventoryStock,
  openStock,
  transactionIdOf,
  transferStock,
} from "@/lib/grocy";
import { undoTransaction } from "@/lib/grocy/endpoints/stock-log";
import { grocyKeys, invalidateGrocyStock } from "@/lib/grocy/query-keys";
import { translateGrocyError } from "@/lib/grocy/errors";
import type { MutationResult } from "@/lib/grocy/schemas/stock";

/** Read hooks. */

export function useStock() {
  return useQuery({ queryKey: grocyKeys.stock, queryFn: getStock });
}

export function useVolatileStock() {
  return useQuery({ queryKey: grocyKeys.volatile, queryFn: getVolatileStock });
}

export function useSystemConfig() {
  return useQuery({ queryKey: grocyKeys.systemConfig, queryFn: getSystemConfig, staleTime: 5 * 60_000 });
}

export function useCurrency(): string {
  const { data } = useSystemConfig();
  return data?.CURRENCY ?? "USD";
}

export function useProducts() {
  return useQuery({ queryKey: grocyKeys.products, queryFn: getProducts, staleTime: 60_000 });
}

export function useLocations() {
  return useQuery({ queryKey: grocyKeys.locations, queryFn: getLocations, staleTime: 60_000 });
}

export function useProductGroups() {
  return useQuery({ queryKey: grocyKeys.productGroups, queryFn: getProductGroups, staleTime: 60_000 });
}

export function useQuantityUnits() {
  return useQuery({ queryKey: grocyKeys.quantityUnits, queryFn: getQuantityUnits, staleTime: 60_000 });
}

export function useStores() {
  return useQuery({ queryKey: grocyKeys.stores, queryFn: getStores, staleTime: 60_000 });
}

export function useStockProduct(productId: number) {
  return useQuery({
    queryKey: grocyKeys.stockProduct(productId),
    queryFn: () => getStockProduct(productId),
    enabled: productId > 0,
  });
}

export function useStockProductEntries(productId: number) {
  return useQuery({
    queryKey: grocyKeys.stockProductEntries(productId),
    queryFn: () => getStockProductEntries(productId),
    enabled: productId > 0,
  });
}

export function useStockLog() {
  return useQuery({ queryKey: grocyKeys.stockLog, queryFn: getStockLog });
}

/** Mutation scaffolding: invalidate + success toast with one-click Undo. */

interface MutationToastContext {
  productName?: string;
}

function useStockMutationToast() {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  return {
    onSuccess(result: MutationResult, context: MutationToastContext) {
      void invalidateGrocyStock(queryClient);
      const what = context.productName ?? "";
      const txId = transactionIdOf(result);
      const options =
        txId !== null
          ? {
              action: {
                label: tCommon("undo"),
                onClick: () => {
                  undoTransaction(txId)
                    .then(() => {
                      void invalidateGrocyStock(queryClient);
                      toast.success(t("undoneToast"));
                    })
                    .catch((error: unknown) => {
                      toast.error(translateGrocyError(error, tCommon));
                    });
                },
              },
            }
          : undefined;
      toast.success(t("transactionDone", { what }), { ...options, duration: 8000 });
    },
    onError(error: unknown) {
      toast.error(translateGrocyError(error, tCommon));
    },
  };
}

export function useAddStock() {
  const handlers = useStockMutationToast();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: number; input: AddStockInput; productName?: string }) =>
      addStock(productId, input),
    onSuccess: (result, variables) =>
      handlers.onSuccess(result, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useConsumeStock() {
  const handlers = useStockMutationToast();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: number; input: ConsumeStockInput; productName?: string }) =>
      consumeStock(productId, input),
    onSuccess: (result, variables) =>
      handlers.onSuccess(result, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useInventoryStock() {
  const handlers = useStockMutationToast();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: number; input: InventoryStockInput; productName?: string }) =>
      inventoryStock(productId, input),
    onSuccess: (result, variables) => handlers.onSuccess(result, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useTransferStock() {
  const handlers = useStockMutationToast();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: number; input: TransferStockInput; productName?: string }) =>
      transferStock(productId, input),
    onSuccess: (result, variables) =>
      handlers.onSuccess(result, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useOpenStock() {
  const handlers = useStockMutationToast();
  return useMutation({
    mutationFn: ({ productId, input }: { productId: number; input: OpenStockInput; productName?: string }) =>
      openStock(productId, input),
    onSuccess: (result, variables) =>
      handlers.onSuccess(result, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useUndoTransaction() {
  const t = useTranslations("transactions");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (transactionId: string) => undoTransaction(transactionId),
    onSuccess: () => {
      void invalidateGrocyStock(queryClient);
      toast.success(t("undoSuccess"));
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}
