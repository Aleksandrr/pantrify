import type { QueryClient } from "@tanstack/react-query";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";
import type { BatteryChargeCycle, BatteryCurrent, ChoreLog, ChoreCurrent, TaskObject } from "@/lib/grocy/schemas/household";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { formatDbTimestamp, resolveShoppingRow } from "@/modules/shopping/shopping-logic";
import type { QueueOp } from "./queue-types";

/**
 * Optimistic cache patches applied when an operation is queued offline. They
 * are intentionally approximate (prices, per-location amounts and volatile
 * counters are left alone) — the post-sync invalidation refetches the truth.
 * Temp rows use negative ids so they can never collide with server ids.
 */

function clampAmount(value: number): number {
  return Math.max(0, value);
}

function patchStock(
  qc: QueryClient,
  productId: number,
  patch: (item: CurrentStockItem) => CurrentStockItem,
): void {
  qc.setQueryData<CurrentStockItem[]>(grocyKeys.stock, (items) =>
    items?.map((item) => (item.product_id === productId ? patch(item) : item)),
  );
}

function patchShoppingItems(
  qc: QueryClient,
  patch: (items: ShoppingListItem[]) => ShoppingListItem[],
): void {
  qc.setQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems, (items) =>
    items !== undefined ? patch(items) : undefined,
  );
}

export function applyOptimisticOp(qc: QueryClient, op: QueueOp): void {
  switch (op.kind) {
    case "stock.add":
      patchStock(qc, op.productId, (item) => ({
        ...item,
        amount: item.amount + op.input.amount,
        amount_aggregated: item.amount_aggregated + op.input.amount,
      }));
      return;
    case "stock.consume":
      patchStock(qc, op.productId, (item) => ({
        ...item,
        amount: clampAmount(item.amount - op.input.amount),
        amount_aggregated: clampAmount(item.amount_aggregated - op.input.amount),
      }));
      return;
    case "stock.inventory":
      patchStock(qc, op.productId, (item) => ({
        ...item,
        amount: op.input.new_amount,
        amount_aggregated: op.input.new_amount,
      }));
      return;
    case "stock.open":
      patchStock(qc, op.productId, (item) => ({
        ...item,
        amount_opened: clampAmount(item.amount_opened + (op.input.amount ?? 1)),
      }));
      return;
    case "stock.transfer":
      // Per-location amounts are not part of the aggregate cache — no patch.
      return;

    case "shopping.add":
      patchShoppingItems(qc, (items) => {
        const existing = resolveShoppingRow(items, {
          listId: op.listId,
          productId: op.productId,
          note: op.note,
        });
        if (existing !== null) {
          return items.map((item) =>
            item.id === existing.id ? { ...item, amount: item.amount + op.amount } : item,
          );
        }
        const tempRow: ShoppingListItem = {
          id: -Date.now(),
          shopping_list_id: op.listId,
          product_id: op.productId,
          note: op.note,
          amount: op.amount,
          qu_id: op.quId,
          done: false,
          row_created_timestamp: formatDbTimestamp(new Date()),
        };
        return [...items, tempRow];
      });
      return;
    case "shopping.setDone":
      patchShoppingItems(qc, (items) => {
        const existing = resolveShoppingRow(items, {
          listId: op.listId,
          productId: op.productId,
          note: op.note,
        });
        if (existing === null) return items;
        return items.map((item) => (item.id === existing.id ? { ...item, done: op.done } : item));
      });
      return;
    case "shopping.remove":
      patchShoppingItems(qc, (items) => {
        const existing = resolveShoppingRow(items, {
          listId: op.listId,
          productId: op.productId,
          note: op.note,
        });
        if (existing === null) return items;
        return items.filter((item) => item.id !== existing.id);
      });
      return;
    case "shopping.setAmount":
      patchShoppingItems(qc, (items) => {
        const existing = resolveShoppingRow(items, {
          listId: op.listId,
          productId: op.productId,
          note: op.note,
        });
        if (existing === null) return items;
        if (op.amount <= 0) return items.filter((item) => item.id !== existing.id);
        return items.map((item) => (item.id === existing.id ? { ...item, amount: op.amount } : item));
      });
      return;
    case "shopping.clearDone":
      patchShoppingItems(qc, (items) =>
        items.filter((item) => !(item.shopping_list_id === op.listId && item.done)),
      );
      return;
    case "shopping.addMissing":
      // Unknown set of rows until the post-sync refetch — no patch.
      return;
    case "recipe.consume":
      // Per-ingredient amounts are resolved server-side — no stock patch,
      // the post-sync invalidation refetches the truth.
      return;

    case "chore.execute": {
      // Mark the chore as just-tracked; the next scheduled time is recalculated
      // server-side and arrives with the post-sync refetch.
      qc.setQueryData<ChoreCurrent[]>(grocyKeys.choresCurrent, (rows) =>
        rows?.map((row) =>
          row.chore_id === op.choreId ? { ...row, last_tracked_time: op.trackedTime } : row,
        ),
      );
      qc.setQueryData<ChoreLog[]>(grocyKeys.choreLog(op.choreId), (rows) => {
        const tempRow: ChoreLog = {
          id: -Date.now(),
          chore_id: op.choreId,
          tracked_time: op.trackedTime,
          done_by_user_id: null,
          row_created_timestamp: op.trackedTime,
          undone: false,
          undone_timestamp: null,
          skipped: op.skipped,
          scheduled_execution_time: null,
        };
        return rows !== undefined ? [tempRow, ...rows] : [tempRow];
      });
      return;
    }
    case "battery.charge": {
      qc.setQueryData<BatteryCurrent[]>(grocyKeys.batteriesCurrent, (rows) =>
        rows?.map((row) =>
          row.battery_id === op.batteryId ? { ...row, last_tracked_time: op.trackedTime } : row,
        ),
      );
      qc.setQueryData<BatteryChargeCycle[]>(grocyKeys.batteryChargeCycles(op.batteryId), (rows) => {
        const tempRow: BatteryChargeCycle = {
          id: -Date.now(),
          battery_id: op.batteryId,
          tracked_time: op.trackedTime,
          undone: false,
          undone_timestamp: null,
          row_created_timestamp: op.trackedTime,
        };
        return rows !== undefined ? [tempRow, ...rows] : [tempRow];
      });
      return;
    }
    case "task.complete":
      qc.setQueryData<TaskObject[]>(grocyKeys.tasks, (rows) =>
        rows?.map((row) =>
          row.id === op.taskId ? { ...row, done: true, done_timestamp: op.doneTime } : row,
        ),
      );
      return;
    case "task.undo":
      qc.setQueryData<TaskObject[]>(grocyKeys.tasks, (rows) =>
        rows?.map((row) => (row.id === op.taskId ? { ...row, done: false, done_timestamp: null } : row)),
      );
      return;
  }
}
