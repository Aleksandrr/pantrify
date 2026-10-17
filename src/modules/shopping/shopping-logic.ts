import type { Product, ProductGroup, QuantityUnit } from "@/lib/grocy/schemas/product";
import type { ShoppingListItem } from "@/lib/grocy/schemas/shopping";

/** Pure view-model logic for the shopping module (unit-tested). */

export interface ShoppingItemView {
  itemId: number;
  productId: number | null;
  /** Product name, or the note text for free-text items. */
  name: string;
  note: string | null;
  amount: number;
  qu: string;
  done: boolean;
  groupId: number | null;
}

export interface ShoppingGroupView {
  groupId: number | null;
  label: string;
  items: ShoppingItemView[];
}

export interface ShoppingTotals {
  total: number;
  done: number;
}

/** Rows of one list. */
export function itemsOfList(items: ShoppingListItem[], listId: number): ShoppingListItem[] {
  return items.filter((item) => item.shopping_list_id === listId);
}

export function buildItemViews(
  items: ShoppingListItem[],
  products: Product[],
  quantityUnits: QuantityUnit[],
): ShoppingItemView[] {
  const productById = new Map<number, Product>();
  for (const product of products) productById.set(product.id, product);

  const quById = new Map<number, QuantityUnit>();
  for (const qu of quantityUnits) quById.set(qu.id, qu);

  return items.map((item) => {
    const product = item.product_id !== null ? (productById.get(item.product_id) ?? null) : null;
    const quName =
      item.qu_id !== null
        ? (quById.get(item.qu_id)?.name ?? "")
        : product !== null
          ? (quById.get(product.qu_id_purchase)?.name ?? "")
          : "";
    return {
      itemId: item.id,
      productId: item.product_id,
      name: product?.name ?? item.note ?? "",
      note: item.note,
      amount: item.amount,
      qu: quName,
      done: item.done,
      groupId: product?.product_group_id ?? null,
    };
  });
}

/** Case-insensitive substring search over name/note. */
export function searchItems(views: ShoppingItemView[], query: string): ShoppingItemView[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return views;
  return views.filter(
    (view) =>
      view.name.toLowerCase().includes(needle) ||
      (view.note !== null && view.note.toLowerCase().includes(needle)),
  );
}

/** Group by product group; unmatched/null group goes last. */
export function groupItems(views: ShoppingItemView[], groups: ProductGroup[]): ShoppingGroupView[] {
  const groupById = new Map<number, ProductGroup>();
  for (const group of groups) groupById.set(group.id, group);

  const buckets = new Map<number | null, ShoppingItemView[]>();
  for (const view of views) {
    const bucket = buckets.get(view.groupId) ?? [];
    bucket.push(view);
    buckets.set(view.groupId, bucket);
  }

  const grouped: ShoppingGroupView[] = [...buckets.entries()]
    .filter((entry): entry is [number, ShoppingItemView[]] => entry[0] !== null)
    .sort((a, b) =>
      (groupById.get(a[0])?.name ?? "").localeCompare(groupById.get(b[0])?.name ?? ""),
    )
    .map(([groupId, items]) => ({
      groupId,
      label: groupById.get(groupId)?.name ?? "",
      items,
    }));

  const ungrouped = buckets.get(null) ?? [];
  if (ungrouped.length > 0) {
    grouped.push({ groupId: null, label: "", items: ungrouped });
  }
  return grouped;
}

export function shoppingTotals(views: ShoppingItemView[]): ShoppingTotals {
  return {
    total: views.length,
    done: views.filter((view) => view.done).length,
  };
}

/** Reference to a shopping list row that survives offline queueing (no row id). */
export interface ShoppingRowRef {
  listId: number;
  productId: number | null;
  note?: string | null;
}

/**
 * Find the row a queued operation targets. Non-done rows win over done ones so
 * that "add" merges into the active line; product rows match by product id,
 * free-text rows by exact note text.
 */
export function resolveShoppingRow(items: ShoppingListItem[], ref: ShoppingRowRef): ShoppingListItem | null {
  const inList = items.filter((item) => item.shopping_list_id === ref.listId);
  const note = ref.note ?? null;
  const candidates = inList.filter((item) =>
    ref.productId !== null
      ? item.product_id === ref.productId
      : item.note !== null && item.note.length > 0 && note !== null && item.note === note,
  );
  return candidates.find((item) => !item.done) ?? candidates[0] ?? null;
}

/** Grocy datetime format ("YYYY-MM-DD HH:mm:ss") for locally created rows. */
export function formatDbTimestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
  );
}
