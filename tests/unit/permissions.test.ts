import { describe, expect, it } from "vitest";
import {
  PERMISSION_NAMES,
  assignedPermissionIds,
  resolvePermissionNames,
  type PermissionHierarchyRow,
} from "@/lib/grocy/permissions";

/** The live Grocy permission_hierarchy (demo 4.7.1, 30 nodes, ids 1–30). */
const HIERARCHY: PermissionHierarchyRow[] = [
  { id: 1, name: "ADMIN", parent: null },
  { id: 2, name: "USERS", parent: 1 },
  { id: 3, name: "USERS_CREATE", parent: 2 },
  { id: 4, name: "USERS_EDIT", parent: 3 },
  { id: 5, name: "USERS_READ", parent: 4 },
  { id: 6, name: "USERS_EDIT_SELF", parent: 1 },
  { id: 7, name: "STOCK", parent: 1 },
  { id: 8, name: "SHOPPINGLIST", parent: 1 },
  { id: 9, name: "RECIPES", parent: 1 },
  { id: 10, name: "CHORES", parent: 1 },
  { id: 11, name: "BATTERIES", parent: 1 },
  { id: 12, name: "TASKS", parent: 1 },
  { id: 13, name: "EQUIPMENT", parent: 1 },
  { id: 14, name: "CALENDAR", parent: 1 },
  { id: 15, name: "STOCK_PURCHASE", parent: 7 },
  { id: 16, name: "STOCK_CONSUME", parent: 7 },
  { id: 17, name: "STOCK_INVENTORY", parent: 7 },
  { id: 18, name: "STOCK_TRANSFER", parent: 7 },
  { id: 19, name: "STOCK_OPEN", parent: 7 },
  { id: 20, name: "STOCK_EDIT", parent: 7 },
  { id: 21, name: "SHOPPINGLIST_ITEMS_ADD", parent: 8 },
  { id: 22, name: "SHOPPINGLIST_ITEMS_DELETE", parent: 8 },
  { id: 23, name: "RECIPES_MEALPLAN", parent: 9 },
  { id: 24, name: "CHORE_TRACK_EXECUTION", parent: 10 },
  { id: 25, name: "CHORE_UNDO_EXECUTION", parent: 10 },
  { id: 26, name: "BATTERIES_TRACK_CHARGE_CYCLE", parent: 11 },
  { id: 27, name: "BATTERIES_UNDO_CHARGE_CYCLE", parent: 11 },
  { id: 28, name: "TASKS_UNDO_EXECUTION", parent: 12 },
  { id: 29, name: "TASKS_MARK_COMPLETED", parent: 12 },
  { id: 30, name: "MASTER_DATA_EDIT", parent: 1 },
];

describe("resolvePermissionNames (grocy user_permissions_resolved semantics)", () => {
  it("ADMIN implies all 30 permissions", () => {
    const granted = resolvePermissionNames(HIERARCHY, new Set([1]));
    expect(granted.size).toBe(PERMISSION_NAMES.length);
    for (const name of PERMISSION_NAMES) {
      expect(granted.has(name), name).toBe(true);
    }
  });

  it("a module permission implies itself and its children only", () => {
    const granted = resolvePermissionNames(HIERARCHY, new Set([7]));
    expect([...granted].sort()).toEqual(
      ["STOCK", "STOCK_CONSUME", "STOCK_EDIT", "STOCK_INVENTORY", "STOCK_OPEN", "STOCK_PURCHASE", "STOCK_TRANSFER"].sort(),
    );
  });

  it("a sub-permission does not imply its siblings or the parent", () => {
    // Grocy's resolved view explodes DOWNWARD only: STOCK_PURCHASE alone
    // grants STOCK_PURCHASE — not STOCK, not STOCK_CONSUME.
    const granted = resolvePermissionNames(HIERARCHY, new Set([15]));
    expect([...granted]).toEqual(["STOCK_PURCHASE"]);
  });

  it("multiple assigned permissions union", () => {
    const granted = resolvePermissionNames(HIERARCHY, new Set([10, 12, 30]));
    expect(granted.has("CHORE_TRACK_EXECUTION")).toBe(true);
    expect(granted.has("TASKS_MARK_COMPLETED")).toBe(true);
    expect(granted.has("MASTER_DATA_EDIT")).toBe(true);
    expect(granted.has("STOCK")).toBe(false);
    expect(granted.has("CHORES")).toBe(true);
  });

  it("nothing assigned grants nothing", () => {
    expect(resolvePermissionNames(HIERARCHY, new Set()).size).toBe(0);
  });
});

describe("assignedPermissionIds", () => {
  it("collects permission_id values from the raw API rows", () => {
    const ids = assignedPermissionIds([
      { permission_id: 1, user_id: 1 },
      { permission_id: 7, user_id: 1 },
    ]);
    expect([...ids].sort()).toEqual([1, 7]);
  });

  it("skips malformed rows", () => {
    expect(assignedPermissionIds([{ user_id: 1 }]).size).toBe(0);
  });
});
