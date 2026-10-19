import { z } from "zod";
import { grocyRequest } from "../client";
import { currentUserSchema, userSchema } from "../schemas/misc";

/** User management (7) + current user/settings (5) = 12 operations. */

export function getUsers(): Promise<z.infer<typeof userSchema>[]> {
  return grocyRequest(["users"], z.array(userSchema));
}

export function createUser(input: {
  username: string;
  first_name?: string | null;
  last_name?: string | null;
  password?: string;
}): Promise<undefined> {
  return grocyRequest(["users"], z.undefined(), { method: "POST", body: input });
}

export function updateUser(
  userId: number,
  input: {
    username?: string;
    first_name?: string | null;
    last_name?: string | null;
    password?: string;
    picture_file_name?: string | null;
  },
): Promise<undefined> {
  return grocyRequest(["users", userId], z.undefined(), { method: "PUT", body: input });
}

/**
 * Change the current user's avatar (verified live, iteration #10):
 * PUT /users/{id} OVERWRITES username/first_name/last_name/picture_file_name
 * unconditionally (UsersService::EditUser updates all four columns) and there
 * is no GET /users/{userId} route — so the current values are re-sent from
 * GET /user. Grocy's own userform does the same. The file itself is uploaded
 * separately (files.ts, group "userpictures") by the caller.
 */
export function updateUserPicture(
  user: z.infer<typeof userSchema>,
  pictureFileName: string | null,
): Promise<undefined> {
  return updateUser(user.id, {
    username: user.username,
    first_name: user.first_name,
    last_name: user.last_name,
    picture_file_name: pictureFileName,
  });
}

export function deleteUser(userId: number): Promise<undefined> {
  return grocyRequest(["users", userId], z.undefined(), { method: "DELETE" });
}

const permissionsSchema = z.array(
  z.looseObject({ permission_id: z.number().optional(), user_id: z.number().optional() }),
);

export function getUserPermissions(userId: number): Promise<z.infer<typeof permissionsSchema>> {
  return grocyRequest(["users", userId, "permissions"], permissionsSchema);
}

export function setUserPermissions(
  userId: number,
  permissions: { permission_id: number }[],
): Promise<undefined> {
  return grocyRequest(["users", userId, "permissions"], z.undefined(), { method: "POST", body: permissions });
}

export function updateUserPermissions(
  userId: number,
  permissions: { permission_id: number }[],
): Promise<undefined> {
  return grocyRequest(["users", userId, "permissions"], z.undefined(), { method: "PUT", body: permissions });
}

/** GET /user — current user (demo mode returns an array; normalized by caller). */
export function getCurrentUser(): Promise<z.infer<typeof currentUserSchema>> {
  return grocyRequest(["user"], currentUserSchema);
}

const userSettingsSchema = z.record(z.string(), z.unknown());

/** GET /user/settings — all settings of the current user. */
export function getUserSettings(): Promise<Record<string, unknown>> {
  return grocyRequest(["user", "settings"], userSettingsSchema);
}

const userSettingSchema = z.looseObject({ value: z.unknown().optional() });

/** GET /user/settings/{settingKey}. */
export function getUserSetting(settingKey: string): Promise<{ value?: unknown }> {
  return grocyRequest(["user", "settings", settingKey], userSettingSchema);
}

/** PUT /user/settings/{settingKey}. */
export function setUserSetting(settingKey: string, value: unknown): Promise<undefined> {
  return grocyRequest(["user", "settings", settingKey], z.undefined(), { method: "PUT", body: { value } });
}

/** DELETE /user/settings/{settingKey}. */
export function deleteUserSetting(settingKey: string): Promise<undefined> {
  return grocyRequest(["user", "settings", settingKey], z.undefined(), { method: "DELETE" });
}

const permissionHierarchySchema = z.array(
  z.looseObject({ id: z.number(), name: z.string(), parent: z.number().nullable().optional() }),
);

/** GET /objects/permission_hierarchy — the permission tree (reads are not
 *  permission-checked; used to resolve the current user's effective scope). */
export function getPermissionHierarchy(): Promise<z.infer<typeof permissionHierarchySchema>> {
  return grocyRequest(["objects", "permission_hierarchy"], permissionHierarchySchema);
}
