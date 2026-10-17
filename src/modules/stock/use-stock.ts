"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";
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
import type { QueueOp } from "@/modules/offline/queue-types";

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

/** Served straight away, or accepted into the offline queue for later sync. */
export type StockMutationOutcome = { status: "synced"; result: MutationResult } | { status: "queued" };

/** Mutation scaffolding: invalidate + success toast with one-click Undo. */

interface MutationToastContext {
  productName?: string | undefined;
}

function useStockMutationToast() {
  const t = useTranslations("dialogs");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  return {
    onSuccess(outcome: StockMutationOutcome, context: MutationToastContext) {
      if (outcome.status === "queued") {
        toast.info(tCommon("queuedOffline"), {
          description: context.productName ?? undefined,
        });
        return;
      }
      void invalidateGrocyStock(queryClient);
      const what = context.productName ?? "";
      const result = outcome.result;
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

interface QueuedStockVars<I> {
  productId: number;
  input: I;
  productName?: string;
}

/** Shared mutation shape: direct call when online, offline queue when not. */
function useQueuedStockMutation<I>(
  buildOp: (productId: number, input: I) => QueueOp,
  execute: (productId: number, input: I) => Promise<MutationResult>,
) {
  const handlers = useStockMutationToast();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (variables: QueuedStockVars<I>): Promise<StockMutationOutcome> => {
      const outcome = await run({
        op: buildOp(variables.productId, variables.input),
        productName: variables.productName ?? null,
        execute: () => execute(variables.productId, variables.input),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced", result: outcome.result };
    },
    onSuccess: (outcome, variables) => handlers.onSuccess(outcome, { productName: variables.productName }),
    onError: handlers.onError,
  });
}

export function useAddStock() {
  return useQueuedStockMutation(
    (productId, input: AddStockInput) => ({ kind: "stock.add", productId, input }),
    addStock,
  );
}

export function useConsumeStock() {
  return useQueuedStockMutation(
    (productId, input: ConsumeStockInput) => ({ kind: "stock.consume", productId, input }),
    consumeStock,
  );
}

export function useInventoryStock() {
  return useQueuedStockMutation(
    (productId, input: InventoryStockInput) => ({ kind: "stock.inventory", productId, input }),
    inventoryStock,
  );
}

export function useTransferStock() {
  return useQueuedStockMutation(
    (productId, input: TransferStockInput) => ({ kind: "stock.transfer", productId, input }),
    transferStock,
  );
}

export function useOpenStock() {
  return useQueuedStockMutation(
    (productId, input: OpenStockInput) => ({ kind: "stock.open", productId, input }),
    openStock,
  );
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
