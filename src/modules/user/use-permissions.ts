"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { getPermissionHierarchy, getUserPermissions } from "@/lib/grocy/endpoints/users";
import {
  type PermissionName,
  assignedPermissionIds,
  resolvePermissionNames,
} from "@/lib/grocy/permissions";
import { grocyKeys } from "@/lib/grocy/query-keys";
import { useConnectionStatus } from "@/modules/connection/use-connection";
import { useCurrentUser } from "./use-current-user";

export type PermissionScope =
  | { status: "loading" }
  /** Not connected, offline or a non-admin API key (Grocy: only ADMIN may read
   *  /users/{id}/permissions) — the scope is unknown, so the UI fails open. */
  | { status: "unknown" }
  | { status: "ready"; grants: Set<string> };

const STALE = 10 * 60_000;

/**
 * Effective permissions of the current user (iteration #11): the hierarchy
 * from /objects/permission_hierarchy plus the assigned rows from
 * /users/{myId}/permissions, resolved parent→children exactly like Grocy's
 * user_permissions_resolved view. UI elements and actions outside the scope
 * are hidden; when the scope cannot be read, everything stays visible and
 * the server-side checks (every Grocy write is permission-checked) apply.
 */
export function usePermissions(): { scope: PermissionScope; can: (permission: PermissionName) => boolean } {
  const { data: connection } = useConnectionStatus();
  const { data: user } = useCurrentUser();
  const enabled = connection?.connected === true && user !== null && user !== undefined;

  const hierarchy = useQuery({
    queryKey: grocyKeys.permissionHierarchy,
    queryFn: getPermissionHierarchy,
    enabled,
    staleTime: STALE,
    retry: false,
  });

  const userId = user?.id ?? null;
  const permissions = useQuery({
    queryKey: grocyKeys.userPermissions(userId ?? 0),
    queryFn: () => getUserPermissions(userId as number),
    enabled: enabled && userId !== null,
    staleTime: STALE,
    retry: false,
  });

  const scope: PermissionScope = useMemo(() => {
    if (!enabled) return { status: "unknown" };
    if (hierarchy.isError || permissions.isError) return { status: "unknown" };
    if (hierarchy.data === undefined || permissions.data === undefined) return { status: "loading" };
    const rows = permissions.data;
    const tree = hierarchy.data.flatMap((row) =>
      typeof row.id === "number" && typeof row.name === "string"
        ? [{ id: row.id, name: row.name, parent: typeof row.parent === "number" ? row.parent : null }]
        : [],
    );
    return {
      status: "ready",
      grants: resolvePermissionNames(tree, assignedPermissionIds(rows)),
    };
  }, [enabled, hierarchy.isError, hierarchy.data, permissions.isError, permissions.data]);

  const can = useCallback(
    (permission: PermissionName): boolean => {
      if (scope.status !== "ready") return true; // fail-open
      return scope.grants.has(permission);
    },
    [scope],
  );

  return { scope, can };
}

/** Convenience: the household screen is shown when any module is permitted. */
export function useCanHousehold(): boolean {
  const { can } = usePermissions();
  return can("CHORES") || can("TASKS") || can("BATTERIES") || can("EQUIPMENT");
}
