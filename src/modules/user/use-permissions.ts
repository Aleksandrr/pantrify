"use client";

import { useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { getPermissionHierarchy, getUserPermissions } from "@/lib/grocy/endpoints/users";
import { GrocyApiError } from "@/lib/grocy/client";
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
  /** Not connected, offline, or a non-admin API key (Grocy: only ADMIN may
   *  read /users/{id}/permissions) — the scope is unknown, so the UI fails open. */
  | { status: "unknown" }
  | { status: "ready"; grants: Set<string> };

const STALE = 10 * 60_000;

/**
 * Iteration #59 — the 403 latch. Grocy answers 403 on
 * /users/{id}/permissions for every non-admin key; the UI fails open by
 * design, but the failed query stayed ACTIVE: the broad ["grocy"]
 * invalidation after EVERY mutation plus focus refetches re-fired the
 * request dozens of times per session (each one a red 403 line in the
 * browser console — the user's report). The latch marks the user as
 * "permissions unavailable" in module scope for the rest of the page
 * load: later refetches short-circuit to the null sentinel without any
 * network request. A reload is the retry path; a successful re-connect
 * resets it (use-connection calls resetPermissionsLatch). Not persisted:
 * a fresh page load re-probes exactly once.
 */
const permissionsDeniedUsers = new Set<number>();

export function resetPermissionsLatch(): void {
  permissionsDeniedUsers.clear();
}

/** null — the scope could not be read (non-admin key): fail open. */
type UserPermissionsResult = ReturnType<typeof getUserPermissions> extends Promise<infer R> ? R | null : never;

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
    queryFn: async (): Promise<UserPermissionsResult> => {
      if (userId !== null && permissionsDeniedUsers.has(userId)) return null;
      try {
        return await getUserPermissions(userId as number);
      } catch (error) {
        if (error instanceof GrocyApiError && error.status === 403) {
          // Non-admin key — latch it; the console sees exactly ONE 403 per
          // page load instead of one per invalidation/focus.
          if (userId !== null) permissionsDeniedUsers.add(userId);
          return null;
        }
        throw error;
      }
    },
    enabled: enabled && userId !== null,
    staleTime: STALE,
    retry: false,
  });

  const scope: PermissionScope = useMemo(() => {
    if (!enabled) return { status: "unknown" };
    // Non-403 failures (network, 5xx) still land in the error state.
    if (hierarchy.isError || permissions.isError) return { status: "unknown" };
    if (hierarchy.data === undefined || permissions.data === undefined) return { status: "loading" };
    // null — the non-admin sentinel from the latched queryFn: unknown scope.
    if (permissions.data === null) return { status: "unknown" };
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
