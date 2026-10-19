import type { QueryClient } from "@tanstack/react-query";

/** Centralized TanStack Query keys for Grocy data. */

export const grocyKeys = {
  stock: ["grocy", "stock"] as const,
  volatile: ["grocy", "stock", "volatile"] as const,
  stockProduct: (productId: number) => ["grocy", "stock", "product", productId] as const,
  stockProductEntries: (productId: number) => ["grocy", "stock", "product", productId, "entries"] as const,
  stockProductLocations: (productId: number) => ["grocy", "stock", "product", productId, "locations"] as const,
  priceHistory: (productId: number) => ["grocy", "stock", "product", productId, "price-history"] as const,
  stockLog: ["grocy", "stock", "log"] as const,
  products: ["grocy", "objects", "products"] as const,
  locations: ["grocy", "objects", "locations"] as const,
  quantityUnits: ["grocy", "objects", "quantity_units"] as const,
  productGroups: ["grocy", "objects", "product_groups"] as const,
  stores: ["grocy", "objects", "stores"] as const,
  productBarcodes: ["grocy", "objects", "product_barcodes"] as const,
  systemInfo: ["grocy", "system", "info"] as const,
  systemConfig: ["grocy", "system", "config"] as const,
  currentUser: ["grocy", "user"] as const,
  permissionHierarchy: ["grocy", "objects", "permission_hierarchy"] as const,
  userPermissions: (userId: number) => ["grocy", "user", userId, "permissions"] as const,
  userSettings: ["grocy", "user", "settings"] as const,
  shoppingLists: ["grocy", "objects", "shopping_lists"] as const,
  shoppingItems: ["grocy", "objects", "shopping_list"] as const,
  userfieldDefinitions: ["grocy", "objects", "userfields"] as const,
  userentities: ["grocy", "objects", "userentities"] as const,
  userobjects: ["grocy", "objects", "userobjects"] as const,
  userobjectValues: (entityKey: string) => ["grocy", "userfields", entityKey] as const,
  recipes: ["grocy", "objects", "recipes"] as const,
  recipePositions: ["grocy", "objects", "recipes_pos"] as const,
  recipeFulfillments: ["grocy", "recipes", "fulfillment"] as const,
  mealPlan: ["grocy", "objects", "meal_plan"] as const,
  mealPlanSections: ["grocy", "objects", "meal_plan_sections"] as const,
  choresCurrent: ["grocy", "chores"] as const,
  choreObjects: ["grocy", "objects", "chores"] as const,
  choreLog: (choreId: number | "all") => ["grocy", "objects", "chores_log", choreId] as const,
  tasks: ["grocy", "objects", "tasks"] as const,
  taskCategories: ["grocy", "objects", "task_categories"] as const,
  batteriesCurrent: ["grocy", "batteries"] as const,
  batteryObjects: ["grocy", "objects", "batteries"] as const,
  batteryChargeCycles: (batteryId: number | "all") =>
    ["grocy", "objects", "battery_charge_cycles", batteryId] as const,
  equipment: ["grocy", "objects", "equipment"] as const,
  users: ["grocy", "users"] as const,
};

/** Offline mutation queue state (IndexedDB-backed, not a Grocy query). */
export const queueKeys = {
  all: ["offline-queue"] as const,
};

/** Invalidate everything Grocy-related after a mutation. */
export function invalidateGrocyStock(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: ["grocy"] });
}
