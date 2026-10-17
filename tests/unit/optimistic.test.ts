import { describe, expect, it } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import type { CurrentStockItem } from "@/lib/grocy/schemas/stock";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { applyOptimisticOp } from "@/modules/offline/optimistic";

const stockItem = (productId: number, amount: number, opened = 0): CurrentStockItem =>
  ({
    product_id: productId,
    amount,
    amount_aggregated: amount,
    amount_opened: opened,
    amount_opened_aggregated: opened,
    best_before_date: "2027-04-15",
    due_type: 1,
    is_aggregated_amount: false,
    value: 1,
    product: { id: productId, name: "Cookies" },
  }) as unknown as CurrentStockItem;

const listItem = (id: number, productId: number | null, amount: number, done = false): ShoppingListItem => ({
  id,
  shopping_list_id: 1,
  product_id: productId,
  note: productId === null ? `note-${id}` : null,
  amount,
  qu_id: 3,
  done,
  row_created_timestamp: "2026-10-17 00:50:09",
});

function clientWith(stock: CurrentStockItem[], items: ShoppingListItem[]): QueryClient {
  const qc = new QueryClient();
  qc.setQueryData(grocyKeys.stock, stock);
  qc.setQueryData(grocyKeys.shoppingItems, items);
  return qc;
}

describe("optimistic stock patches", () => {
  it("stock.add increases amount and aggregated amount", () => {
    const qc = clientWith([stockItem(1, 12)], []);
    applyOptimisticOp(qc, { kind: "stock.add", productId: 1, input: { amount: 3 } });
    const rows = qc.getQueryData<CurrentStockItem[]>(grocyKeys.stock);
    expect(rows?.[0]?.amount).toBe(15);
    expect(rows?.[0]?.amount_aggregated).toBe(15);
  });

  it("stock.consume clamps at zero", () => {
    const qc = clientWith([stockItem(1, 2)], []);
    applyOptimisticOp(qc, { kind: "stock.consume", productId: 1, input: { amount: 5 } });
    const rows = qc.getQueryData<CurrentStockItem[]>(grocyKeys.stock);
    expect(rows?.[0]?.amount).toBe(0);
  });

  it("stock.inventory sets the exact amount; stock.open bumps opened amount", () => {
    const qc = clientWith([stockItem(1, 10, 2)], []);
    applyOptimisticOp(qc, { kind: "stock.inventory", productId: 1, input: { new_amount: 4 } });
    expect(qc.getQueryData<CurrentStockItem[]>(grocyKeys.stock)?.[0]?.amount).toBe(4);

    applyOptimisticOp(qc, { kind: "stock.open", productId: 1, input: {} });
    expect(qc.getQueryData<CurrentStockItem[]>(grocyKeys.stock)?.[0]?.amount_opened).toBe(3);
  });

  it("unknown products are left untouched (patch is a no-op)", () => {
    const qc = clientWith([stockItem(1, 12)], []);
    applyOptimisticOp(qc, { kind: "stock.add", productId: 99, input: { amount: 1 } });
    expect(qc.getQueryData<CurrentStockItem[]>(grocyKeys.stock)?.[0]?.amount).toBe(12);
  });
});

describe("optimistic shopping patches", () => {
  it("shopping.add merges into an existing row, or appends a temp row", () => {
    const qc = clientWith([], [listItem(7, 3, 2)]);
    applyOptimisticOp(qc, { kind: "shopping.add", listId: 1, productId: 3, amount: 2, quId: 3, note: null });
    let items = qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems);
    expect(items).toHaveLength(1);
    expect(items?.[0]?.amount).toBe(4);

    applyOptimisticOp(qc, { kind: "shopping.add", listId: 1, productId: 8, amount: 1, quId: null, note: null });
    items = qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems);
    expect(items).toHaveLength(2);
    expect(items?.[1]?.id).toBeLessThan(0);
    expect(items?.[1]?.amount).toBe(1);
  });

  it("shopping.setDone toggles the resolved row", () => {
    const qc = clientWith([], [listItem(7, 3, 2)]);
    applyOptimisticOp(qc, { kind: "shopping.setDone", listId: 1, productId: 3, note: null, done: true });
    expect(qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems)?.[0]?.done).toBe(true);
  });

  it("shopping.remove drops the row; shopping.setAmount=0 removes it too", () => {
    const qc = clientWith([], [listItem(7, 3, 2), listItem(8, 4, 1)]);
    applyOptimisticOp(qc, { kind: "shopping.remove", listId: 1, productId: 3, note: null });
    let items = qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems);
    expect(items?.map((item) => item.id)).toEqual([8]);

    applyOptimisticOp(qc, { kind: "shopping.setAmount", listId: 1, productId: 4, note: null, amount: 0 });
    items = qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems);
    expect(items).toHaveLength(0);
  });

  it("shopping.clearDone removes done rows of that list only", () => {
    const qc = clientWith([], [listItem(7, 3, 2, true), listItem(8, 4, 1), { ...listItem(9, 5, 1, true), shopping_list_id: 2 }]);
    applyOptimisticOp(qc, { kind: "shopping.clearDone", listId: 1 });
    const items = qc.getQueryData<ShoppingListItem[]>(grocyKeys.shoppingItems);
    expect(items?.map((item) => item.id)).toEqual([8, 9]);
  });
});
