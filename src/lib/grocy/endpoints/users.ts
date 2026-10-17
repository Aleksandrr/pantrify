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
  },
): Promise<undefined> {
  return grocyRequest(["users", userId], z.undefined(), { method: "PUT", body: input });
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
