import { z } from "zod";
import { grocyRequest } from "../client";
import {
  batteryChargeCycleSchema,
  batteryCurrentSchema,
  batteryDetailSchema,
  batteryObjectSchema,
} from "../schemas/household";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Battery operations. Contracts verified live (demo 4.7.1). */

/** GET /batteries — current state; `battery` embeds the editable row. */
export function getBatteries(): Promise<z.infer<typeof batteryCurrentSchema>[]> {
  return grocyRequest(["batteries"], z.array(batteryCurrentSchema));
}

/** GET /batteries/{batteryId} — row plus last_charged / charge_cycles_count. */
export function getBattery(batteryId: number): Promise<z.infer<typeof batteryDetailSchema>> {
  return grocyRequest(["batteries", batteryId], batteryDetailSchema);
}

/** POST /batteries/{batteryId}/charge — returns the created charge cycle row. */
export function chargeBattery(
  batteryId: number,
  input: { tracked_time?: string } = {},
): Promise<z.infer<typeof batteryChargeCycleSchema>> {
  return grocyRequest(["batteries", batteryId, "charge"], batteryChargeCycleSchema, {
    method: "POST",
    body: input,
  });
}

/** POST /batteries/charge-cycles/{chargeCycleId}/undo — 204; already undone → 400. */
export function undoBatteryChargeCycle(chargeCycleId: number): Promise<undefined> {
  return grocyRequest(["batteries", "charge-cycles", chargeCycleId, "undo"], z.undefined(), { method: "POST" });
}

/** GET /batteries/{batteryId}/printlabel. */
export function printBatteryLabel(batteryId: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["batteries", batteryId, "printlabel"], printResultSchema);
}

// ─── Generic-entity access (/objects) with typed schemas ────────────────────

/** All battery rows (editable shape) — /objects/batteries. */
export function getBatteryObjects(): Promise<z.infer<typeof batteryObjectSchema>[]> {
  return grocyRequest(["objects", "batteries"], z.array(batteryObjectSchema));
}

export function createBattery(body: Record<string, unknown>): Promise<{ created_object_id: number }> {
  return grocyRequest(["objects", "batteries"], z.object({ created_object_id: z.coerce.number() }), {
    method: "POST",
    body,
  });
}

export function updateBattery(batteryId: number, body: Record<string, unknown>): Promise<undefined> {
  return grocyRequest(["objects", "batteries", batteryId], z.undefined(), { method: "PUT", body });
}

export function deleteBattery(batteryId: number): Promise<undefined> {
  return grocyRequest(["objects", "batteries", batteryId], z.undefined(), { method: "DELETE" });
}

/** GET /objects/battery_charge_cycles — newest first (see chores.ts for param syntax). */
export function getBatteryChargeCycles(
  filter: { batteryId?: number; limit?: number } = {},
): Promise<z.infer<typeof batteryChargeCycleSchema>[]> {
  const query: Record<string, string | number | readonly string[]> = { order: "tracked_time:desc" };
  if (filter.batteryId !== undefined) query["query[]"] = [`battery_id=${filter.batteryId}`];
  if (filter.limit !== undefined) query.limit = filter.limit;
  return grocyRequest(["objects", "battery_charge_cycles"], z.array(batteryChargeCycleSchema), { query });
}
