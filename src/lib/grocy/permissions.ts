/**
 * Grocy permission model (verified live + grocy master migrations/0110.sql,
 * iteration #11): a `permission_hierarchy` tree where "If the user has the
 * parent permission, the user also has the child permission" — the granted
 * set explodes DOWNWARD from every assigned permission (the DB view
 * `user_permissions_resolved` does exactly that). ADMIN is the root, so it
 * implies all 30 permissions.
 *
 * The API surfaces: GET /objects/permission_hierarchy (readable by any
 * authenticated user) and GET /users/{userId}/permissions (ADMIN only — the
 * raw assigned rows). A non-admin API key therefore CANNOT learn its own
 * scope; the client fails open in that case (server-side checks still apply
 * on every write, mirrors of Grocy's own view-level gating).
 */

export const PERMISSION_NAMES = [
  "ADMIN",
  "USERS",
  "USERS_CREATE",
  "USERS_EDIT",
  "USERS_READ",
  "USERS_EDIT_SELF",
  "STOCK",
  "SHOPPINGLIST",
  "RECIPES",
  "CHORES",
  "BATTERIES",
  "TASKS",
  "EQUIPMENT",
  "CALENDAR",
  "STOCK_PURCHASE",
  "STOCK_CONSUME",
  "STOCK_INVENTORY",
  "STOCK_TRANSFER",
  "STOCK_OPEN",
  "STOCK_EDIT",
  "SHOPPINGLIST_ITEMS_ADD",
  "SHOPPINGLIST_ITEMS_DELETE",
  "RECIPES_MEALPLAN",
  "CHORE_TRACK_EXECUTION",
  "CHORE_UNDO_EXECUTION",
  "BATTERIES_TRACK_CHARGE_CYCLE",
  "BATTERIES_UNDO_CHARGE_CYCLE",
  "TASKS_UNDO_EXECUTION",
  "TASKS_MARK_COMPLETED",
  "MASTER_DATA_EDIT",
] as const;

export type PermissionName = (typeof PERMISSION_NAMES)[number];

export interface PermissionHierarchyRow {
  id: number;
  name: string;
  parent: number | null;
}

export interface AssignedPermissionRow {
  permission_id?: number | undefined;
  user_id?: number | undefined;
}

/**
 * Effective granted permission names: a permission is granted when the user
 * was assigned it directly OR any of its ancestors (parent chain up to the
 * root) — the parent implies the child.
 */
export function resolvePermissionNames(
  hierarchy: readonly PermissionHierarchyRow[],
  assignedIds: ReadonlySet<number>,
): Set<string> {
  const byId = new Map<number, PermissionHierarchyRow>();
  for (const row of hierarchy) byId.set(row.id, row);

  const granted = new Set<string>();
  for (const row of hierarchy) {
    let cursor: PermissionHierarchyRow | undefined = row;
    while (cursor !== undefined) {
      if (assignedIds.has(cursor.id)) {
        granted.add(row.name);
        break;
      }
      cursor = cursor.parent === null ? undefined : byId.get(cursor.parent);
    }
  }
  return granted;
}

/** Assigned permission ids from the raw /users/{id}/permissions rows. */
export function assignedPermissionIds(rows: readonly AssignedPermissionRow[]): Set<number> {
  const ids = new Set<number>();
  for (const row of rows) {
    if (typeof row.permission_id === "number") ids.add(row.permission_id);
  }
  return ids;
}

/**
 * UI gate helpers mirroring Grocy's own view-level gating (sidebar
 * `permission-XXX` classes + per-page button gating in the blades).
 * Keep in sync with grocy/views/layout/default.blade.php.
 */

/** The module views that make up the household screen. */
export const HOUSEHOLD_MODULE_PERMS = ["CHORES", "TASKS", "BATTERIES", "EQUIPMENT"] as const;
