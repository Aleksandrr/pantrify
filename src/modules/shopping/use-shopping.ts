"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  addMissingProductsToShoppingList,
  addProductToShoppingList,
  clearShoppingList,
  createShoppingListItem,
  createShoppingList,
  deleteShoppingListItem,
  deleteShoppingList,
  getShoppingListItems,
  getShoppingLists,
  updateShoppingListItem,
  updateShoppingList,
} from "@/lib/grocy";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { translateGrocyError } from "@/lib/grocy/errors";
import { executeQueueOp } from "@/modules/offline/queue-registry";
import type { QueueOp } from "@/modules/offline/queue-types";
import { useQueuedMutationRun } from "@/modules/offline/use-offline-queue";

/** Read hooks. */

export function useShoppingLists() {
  return useQuery({ queryKey: grocyKeys.shoppingLists, queryFn: getShoppingLists, staleTime: 60_000 });
}

export function useShoppingItems() {
  return useQuery({ queryKey: grocyKeys.shoppingItems, queryFn: getShoppingListItems });
}

/** Served straight away, or accepted into the offline queue for later sync. */
export type ShoppingOutcome = { status: "synced" } | { status: "queued" };

/** Identifies a row both online (by row id) and inside the queue (by list + product/note). */
export interface ShoppingRowIdentity {
  itemId: number;
  listId: number;
  productId: number | null;
  note: string | null;
  productName: string | null;
}

function useShoppingMutationBase() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();

  const invalidate = (): void => {
    void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingItems });
    void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingLists });
  };

  return {
    invalidate,
    onSuccessQueued(): ShoppingOutcome {
      toast.info(tCommon("queuedOffline"));
      return { status: "queued" };
    },
    onError(error: unknown): void {
      toast.error(translateGrocyError(error, tCommon));
    },
  };
}

/**
 * Temp rows (negative ids) only exist while their create-operation sits in the
 * offline queue; for those, even the online path resolves the row the same way
 * the queue executor will, instead of calling an id that does not exist yet.
 */
async function executeShoppingOp(op: QueueOp, itemId: number): Promise<void> {
  if (itemId > 0 && op.kind !== "shopping.add") {
    switch (op.kind) {
      case "shopping.setDone":
        return updateShoppingListItem(itemId, { done: op.done ? 1 : 0 });
      case "shopping.remove":
        return deleteShoppingListItem(itemId);
      case "shopping.setAmount":
        return op.amount <= 0 ? deleteShoppingListItem(itemId) : updateShoppingListItem(itemId, { amount: op.amount });
      default:
        break;
    }
  }
  return executeQueueOp(op);
}

export function useAddShoppingItem() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: {
      listId: number;
      productId: number | null;
      amount: number;
      quId: number | null;
      note: string | null;
      productName: string | null;
    }): Promise<ShoppingOutcome> => {
      const op: QueueOp = {
        kind: "shopping.add",
        listId: vars.listId,
        productId: vars.productId,
        amount: vars.amount,
        quId: vars.quId,
        note: vars.note,
      };
      const outcome = await run({
        op,
        productName: vars.productName,
        execute: () =>
          vars.productId !== null
            ? addProductToShoppingList({
                list_id: vars.listId,
                product_id: vars.productId,
                amount: vars.amount,
                ...(vars.quId !== null ? { qu_id: vars.quId } : {}),
                ...(vars.note !== null && vars.note.length > 0 ? { note: vars.note } : {}),
              })
            : createShoppingListItem({
                shopping_list_id: vars.listId,
                product_id: null,
                note: vars.note,
                amount: vars.amount,
                qu_id: null,
              }).then(() => undefined),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useSetShoppingItemDone() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { row: ShoppingRowIdentity; done: boolean }): Promise<ShoppingOutcome> => {
      const op: QueueOp = {
        kind: "shopping.setDone",
        listId: vars.row.listId,
        productId: vars.row.productId,
        note: vars.row.note,
        done: vars.done,
      };
      const outcome = await run({
        op,
        productName: vars.row.productName,
        execute: () => executeShoppingOp(op, vars.row.itemId),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useRemoveShoppingItem() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { row: ShoppingRowIdentity }): Promise<ShoppingOutcome> => {
      const op: QueueOp = {
        kind: "shopping.remove",
        listId: vars.row.listId,
        productId: vars.row.productId,
        note: vars.row.note,
      };
      const outcome = await run({
        op,
        productName: vars.row.productName,
        execute: () => executeShoppingOp(op, vars.row.itemId),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

/** Inline amount stepper: amount 0 removes the row (mirrors the queue executor). */
export function useSetShoppingItemAmount() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { row: ShoppingRowIdentity; amount: number }): Promise<ShoppingOutcome> => {
      const op: QueueOp = {
        kind: "shopping.setAmount",
        listId: vars.row.listId,
        productId: vars.row.productId,
        note: vars.row.note,
        amount: vars.amount,
      };
      const outcome = await run({
        op,
        productName: vars.row.productName,
        execute: () => executeShoppingOp(op, vars.row.itemId),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useClearShoppingDone() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { listId: number }): Promise<ShoppingOutcome> => {
      const op: QueueOp = { kind: "shopping.clearDone", listId: vars.listId };
      const outcome = await run({
        op,
        productName: null,
        execute: () => clearShoppingList({ list_id: vars.listId, done_only: true }),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

export function useAddMissingProducts() {
  const base = useShoppingMutationBase();
  const { run } = useQueuedMutationRun();
  return useMutation({
    mutationFn: async (vars: { listId: number }): Promise<ShoppingOutcome> => {
      const op: QueueOp = { kind: "shopping.addMissing", listId: vars.listId };
      const outcome = await run({
        op,
        productName: null,
        execute: () => addMissingProductsToShoppingList({ list_id: vars.listId }),
      });
      return outcome.status === "queued" ? { status: "queued" } : { status: "synced" };
    },
    onSuccess: (outcome) => {
      if (outcome.status === "queued") base.onSuccessQueued();
      else base.invalidate();
    },
    onError: base.onError,
  });
}

/* ---- Purchase (shopping list) management: online-only like master data —
 * a list is structural metadata, queueing its creation offline would leave
 * items pointing at an id that may never exist. ---- */

export function useCreateShoppingList() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { name: string }) => createShoppingList({ name: vars.name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingLists });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useRenameShoppingList() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: number; name: string }) =>
      updateShoppingList(vars.listId, { name: vars.name }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingLists });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}

export function useDeleteShoppingList() {
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { listId: number }) => deleteShoppingList(vars.listId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingLists });
      void queryClient.invalidateQueries({ queryKey: grocyKeys.shoppingItems });
    },
    onError: (error: unknown) => toast.error(translateGrocyError(error, tCommon)),
  });
}
