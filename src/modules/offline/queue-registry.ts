import {
  GrocyApiError,
  addMissingProductsToShoppingList,
  addStock,
  chargeBattery,
  clearShoppingList,
  completeTask,
  consumeStock,
  createShoppingListItem,
  deleteShoppingListItem,
  executeChore,
  getShoppingListItems,
  inventoryStock,
  openStock,
  transferStock,
  undoTask,
  updateObject,
  updateShoppingListItem,
} from "@/lib/grocy";
import { consumeRecipe } from "@/lib/grocy/endpoints/recipes";
import { resolveShoppingRow } from "@/modules/shopping/shopping-logic";
import type { QueueOp } from "./queue-types";

/**
 * Executors for queued operations. Shopping rows are re-resolved against a
 * fresh GET at execution time: rows created offline only receive their real
 * server id during the sync itself, and a missing row means the operation is
 * stale (someone already removed it) — treated as success, not as an error.
 */

async function resolveShoppingListRow(op: {
  listId: number;
  productId: number | null;
  note: string | null;
}): Promise<Awaited<ReturnType<typeof getShoppingListItems>>[number] | null> {
  const items = await getShoppingListItems();
  return resolveShoppingRow(items, { listId: op.listId, productId: op.productId, note: op.note });
}

export async function executeQueueOp(op: QueueOp): Promise<void> {
  switch (op.kind) {
    case "stock.add":
      await addStock(op.productId, op.input);
      return;
    case "stock.consume":
      await consumeStock(op.productId, op.input);
      return;
    case "stock.inventory":
      await inventoryStock(op.productId, op.input);
      return;
    case "stock.open":
      await openStock(op.productId, op.input);
      return;
    case "stock.transfer":
      await transferStock(op.productId, op.input);
      return;

    case "shopping.add": {
      const row = await resolveShoppingListRow(op);
      if (row !== null) {
        await updateShoppingListItem(row.id, { amount: row.amount + op.amount });
      } else {
        await createShoppingListItem({
          shopping_list_id: op.listId,
          product_id: op.productId,
          note: op.note,
          amount: op.amount,
          qu_id: op.quId,
        });
      }
      return;
    }
    case "shopping.setDone": {
      const row = await resolveShoppingListRow(op);
      if (row !== null) await updateShoppingListItem(row.id, { done: op.done ? 1 : 0 });
      return;
    }
    case "shopping.remove": {
      const row = await resolveShoppingListRow(op);
      if (row !== null) await deleteShoppingListItem(row.id);
      return;
    }
    case "shopping.setAmount": {
      const row = await resolveShoppingListRow(op);
      if (row === null) return;
      if (op.amount <= 0) await deleteShoppingListItem(row.id);
      else await updateShoppingListItem(row.id, { amount: op.amount });
      return;
    }
    case "shopping.clearDone":
      await clearShoppingList({ list_id: op.listId, done_only: true });
      return;
    case "shopping.addMissing":
      await addMissingProductsToShoppingList({ list_id: op.listId });
      return;
    case "recipe.consume": {
      // Grocy consumes per the recipe's desired_servings, so scale first.
      await updateObject("recipes", op.recipeId, { desired_servings: op.servings });
      await consumeRecipe(op.recipeId);
      return;
    }
    case "chore.execute": {
      await executeChore(op.choreId, { tracked_time: op.trackedTime, skipped: op.skipped });
      return;
    }
    case "battery.charge": {
      await chargeBattery(op.batteryId, { tracked_time: op.trackedTime });
      return;
    }
    case "task.complete": {
      await completeTask(op.taskId, { done_time: op.doneTime });
      return;
    }
    case "task.undo": {
      await undoTask(op.taskId);
      return;
    }
  }
}

/** Network dropped again (or request timed out) — stop the sync pass, keep items queued. */
export function isRetryableNetworkError(error: unknown): boolean {
  return error instanceof GrocyApiError && (error.code === "network" || error.code === "timeout");
}
