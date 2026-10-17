import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";

/** System / users / household / misc schemas (verified against demo 4.7.1). */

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
  assigned_to_user: nullableString,
  category: nullableString,
});

export type Task = z.infer<typeof taskSchema>;

export const choreSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  period_type: z.string().optional(),
  period_days: nullableNumber,
  period_config: z.record(z.string(), z.unknown()).optional(),
  track_date_only: boolIntSchema.optional(),
  rollover: boolIntSchema.optional(),
  assignment_type: nullableString.optional(),
  start_date: z.union([z.string(), z.null()]).optional(),
  start_after: nullableNumber.optional(),
  chore_steps: z.array(z.unknown()).optional(),
  userfields: z.record(z.string(), z.unknown()).nullable(),
  row_created_timestamp: dateTimeSchema.optional(),
  active: boolIntSchema.optional(),
  next_execution_assigned_to_user_id: nullableNumber.optional(),
});

export type Chore = z.infer<typeof choreSchema>;

export const choreExecutionResultSchema = z.object({
  id: idSchema.optional(),
  chore_id: idSchema,
  done_by: nullableNumber,
  tracked_time: z.string().optional(),
  row_created_timestamp: dateTimeSchema.optional(),
  next_estimated_execution_time: z.string().optional(),
});

export type ChoreExecutionResult = z.infer<typeof choreExecutionResultSchema>;

export const batterySchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  used_in: nullableString,
  charge_cycle_days: z.number().optional(),
  row_created_timestamp: dateTimeSchema.optional(),
  active: boolIntSchema.optional(),
});

export type Battery = z.infer<typeof batterySchema>;

export const recipeSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  product_id: nullableNumber,
  type: nullableString,
  servings: z.number(),
  not_check_shoppinglist: z.union([z.number(), z.boolean(), z.null()]).optional(),
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullable(),
});

export type Recipe = z.infer<typeof recipeSchema>;

/** Minimal validation for unknown generic entities: must look like a Grocy object row. */
export const genericEntityRowSchema = z.object({
  id: z.union([idSchema, z.string()]),
  row_created_timestamp: z.union([dateTimeSchema, z.string()]),
});

export type GenericEntityRow = { id: number | string } & Record<string, unknown>;
