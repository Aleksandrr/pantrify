import { z } from "zod";
import { boolIntSchema, dateTimeSchema, idSchema, nullableNumber, nullableString } from "./common";
import { userSchema } from "./misc";

/**
 * Household schemas (chores / tasks / batteries / equipment), verified against
 * demo.grocy.info 4.7.1 (2026-10-18). Two shapes exist per entity: the
 * *object* row (`/objects/{entity}`, editable fields) and the *current* view
 * (`/chores`, `/batteries`) with server-calculated schedule state — do not
 * mix them up (see docs/lib/grocy/gotchas.md).
 */

// ─── Chores ─────────────────────────────────────────────────────────────────

/** Editable chore row: GET/POST/PUT/DELETE /objects/chores. */
export const choreObjectSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  /** hourly | daily | weekly | monthly | yearly | adaptive | manually (ChoresService). */
  period_type: z.string(),
  /** Legacy column; reused as "day of month" (1–31) when period_type = monthly. */
  period_days: nullableNumber,
  /** weekly: comma-separated day names ("monday,thursday"); null otherwise. */
  period_config: nullableString,
  /** Every N periods (hours/days/weeks/months/years); 1 for manually/adaptive. */
  period_interval: z.number(),
  track_date_only: boolIntSchema,
  rollover: boolIntSchema,
  assignment_type: nullableString,
  assignment_config: nullableString,
  next_execution_assigned_to_user_id: nullableNumber,
  consume_product_on_execution: boolIntSchema,
  product_id: nullableNumber,
  product_amount: nullableNumber,
  active: boolIntSchema,
  start_date: z.union([z.string(), z.null()]),
  rescheduled_date: z.union([z.string(), z.null()]),
  rescheduled_next_execution_assigned_to_user_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullable(),
});

export type ChoreObject = z.infer<typeof choreObjectSchema>;

/** GET /chores — server-calculated current state per chore. */
export const choreCurrentSchema = z.object({
  /** Row id of the chores_current view — equals chore_id in practice. */
  id: idSchema,
  chore_id: idSchema,
  chore_name: z.string(),
  last_tracked_time: z.union([dateTimeSchema, z.null()]),
  /** 2999-12-31 … sentinel means "no schedule" (manually / no interval). */
  next_estimated_execution_time: z.union([dateTimeSchema, z.null()]),
  track_date_only: boolIntSchema,
  next_execution_assigned_to_user_id: nullableNumber,
  is_rescheduled: boolIntSchema,
  is_reassigned: boolIntSchema,
  next_execution_assigned_user: userSchema.nullable(),
});

export type ChoreCurrent = z.infer<typeof choreCurrentSchema>;

/** POST /chores/{id}/execute response and /objects/chores_log rows. */
export const choreLogSchema = z.object({
  id: idSchema,
  chore_id: idSchema,
  tracked_time: dateTimeSchema,
  done_by_user_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  undone: boolIntSchema,
  undone_timestamp: z.union([dateTimeSchema, z.null()]),
  skipped: boolIntSchema,
  scheduled_execution_time: z.union([dateTimeSchema, z.null()]),
});

export type ChoreLog = z.infer<typeof choreLogSchema>;

/** GET /chores/{id} — object plus server-calculated detail. */
export const choreDetailSchema = z.object({
  chore: choreObjectSchema,
  last_tracked: z.union([dateTimeSchema, z.null()]),
  tracked_count: z.number(),
  last_done_by: userSchema.nullable(),
  next_estimated_execution_time: z.union([dateTimeSchema, z.null()]),
  next_execution_assigned_user: userSchema.nullable(),
  average_execution_frequency_hours: nullableNumber,
});

export type ChoreDetail = z.infer<typeof choreDetailSchema>;

// ─── Tasks ──────────────────────────────────────────────────────────────────

/** GET /objects/tasks — all rows (done included; /api/tasks hides done ones). */
export const taskObjectSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  due_date: z.union([z.string(), z.null()]),
  done: boolIntSchema,
  done_timestamp: z.union([dateTimeSchema, z.null()]),
  category_id: nullableNumber,
  assigned_to_user_id: nullableNumber,
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullable(),
});

export type TaskObject = z.infer<typeof taskObjectSchema>;

export const taskCategorySchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  row_created_timestamp: dateTimeSchema,
  active: boolIntSchema,
});

export type TaskCategory = z.infer<typeof taskCategorySchema>;

// ─── Batteries ──────────────────────────────────────────────────────────────

/** Editable battery row: /objects/batteries. charge_interval_days = 0 → no schedule. */
export const batteryObjectSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  used_in: nullableString,
  charge_interval_days: z.number(),
  active: boolIntSchema,
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullable(),
});

export type BatteryObject = z.infer<typeof batteryObjectSchema>;

/** GET /batteries — current state; `battery` embeds the editable row. */
export const batteryCurrentSchema = z.object({
  id: idSchema,
  battery_id: idSchema,
  last_tracked_time: z.union([dateTimeSchema, z.null()]),
  /** 2999-12-31 … sentinel means "no schedule" (interval = 0 or just charged). */
  next_estimated_charge_time: z.union([dateTimeSchema, z.null()]),
  battery: batteryObjectSchema,
});

export type BatteryCurrent = z.infer<typeof batteryCurrentSchema>;

/** GET /batteries/{batteryId} — row plus charge detail. */
export const batteryDetailSchema = z.object({
  battery: batteryObjectSchema,
  last_charged: z.union([dateTimeSchema, z.null()]),
  charge_cycles_count: z.number(),
  next_estimated_charge_time: z.union([dateTimeSchema, z.null()]),
});

export type BatteryDetail = z.infer<typeof batteryDetailSchema>;

/** POST /batteries/{id}/charge response and /objects/battery_charge_cycles rows. */
export const batteryChargeCycleSchema = z.object({
  id: idSchema,
  battery_id: idSchema,
  tracked_time: dateTimeSchema,
  undone: boolIntSchema,
  undone_timestamp: z.union([dateTimeSchema, z.null()]),
  row_created_timestamp: dateTimeSchema,
});

export type BatteryChargeCycle = z.infer<typeof batteryChargeCycleSchema>;

// ─── Equipment ──────────────────────────────────────────────────────────────

/** GET /objects/equipment — description is HTML; manual served via /files. */
export const equipmentSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: nullableString,
  instruction_manual_file_name: nullableString,
  row_created_timestamp: dateTimeSchema,
  userfields: z.record(z.string(), z.unknown()).nullable(),
});

export type Equipment = z.infer<typeof equipmentSchema>;
