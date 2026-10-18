import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";

/** System / users / misc schemas (verified against demo 4.7.1). */

export const systemInfoSchema = z.object({
  grocy_version: z.object({
    Version: z.string(),
    ReleaseDate: z.string().optional(),
  }),
  php_version: z.string().optional(),
  sqlite_version: z.string().optional(),
  db_version: z.number().optional(),
  os: z.string().optional(),
  client: z.string().optional(),
});

export type SystemInfo = z.infer<typeof systemInfoSchema>;

export const systemTimeSchema = z.object({
  timezone: z.string().optional(),
  time_local: z.string().optional(),
  time_utc: z.string().optional(),
  time_utc_offset_sec: z.number().optional(),
  timestamp: z.number().optional(),
  is_weekend: z.boolean().optional(),
});

export type SystemTime = z.infer<typeof systemTimeSchema>;

export const dbChangedTimeSchema = z.object({
  changed_time: dateTimeSchema,
});

export type DbChangedTime = z.infer<typeof dbChangedTimeSchema>;

/** Only the fields the frontend actually uses from /system/config (uppercase keys, zod-loose). */
export const systemConfigSchema = z.looseObject({
  MODE: z.string().optional(),
  LOCALE: z.string().optional(),
  CURRENCY: z.string().optional(),
  ENERGY_UNIT: z.string().optional(),
  BASE_PATH: z.string().optional(),
  BASE_URL: z.string().optional(),
  ENTRY_PAGE: z.string().optional(),
  DISABLE_AUTH: z.boolean().optional(),
});

export type SystemConfig = z.infer<typeof systemConfigSchema>;

export const userSchema = z.object({
  id: idSchema,
  username: z.string(),
  first_name: nullableString,
  last_name: nullableString,
  display_name: nullableString,
  picture_file_name: nullableString,
  row_created_timestamp: dateTimeSchema,
});

export type User = z.infer<typeof userSchema>;

/** Demo mode returns an array for /user, regular instances a single object. */
export const currentUserSchema = z.union([userSchema, z.array(userSchema)]);

export type CurrentUser = z.infer<typeof currentUserSchema>;

export function normalizeCurrentUser(value: CurrentUser): User | null {
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

/** User permission response: list of permission keys with effective value. */
export const userPermissionsSchema = z.array(
  z.object({
    permission: z.string(),
    has_permission: z.boolean().optional(),
    value: z.boolean().optional(),
  }),
);

export type UserPermissions = z.infer<typeof userPermissionsSchema>;

/** GET /api/tasks (undone only, enriched): category / assigned_to_user are
 *  embedded OBJECTS (verified live), not strings. */
export const taskSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  due_date: z.union([z.string(), z.null()]),
  done: boolIntSchema,
  done_timestamp: z.union([z.string(), z.null()]),
  category_id: nullableNumber,
  assigned_to_user_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  assigned_to_user: z
    .object({
      id: idSchema,
      username: z.string(),
      display_name: nullableString,
    })
    .nullable(),
  category: z
    .object({
      id: idSchema,
      name: z.string(),
      description: nullableString,
    })
    .nullable(),
});

export type Task = z.infer<typeof taskSchema>;

/** Minimal validation for unknown generic entities: must look like a Grocy object row. */
export const genericEntityRowSchema = z.object({
  id: z.union([idSchema, z.string()]),
  row_created_timestamp: z.union([dateTimeSchema, z.string()]),
});

export type GenericEntityRow = { id: number | string } & Record<string, unknown>;
