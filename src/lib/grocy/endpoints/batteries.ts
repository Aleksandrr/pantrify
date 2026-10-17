import { z } from "zod";
import { grocyRequest } from "../client";
import { batterySchema } from "../schemas/misc";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Battery operations (5). */

export function getBatteries(): Promise<z.infer<typeof batterySchema>[]> {
  return grocyRequest(["batteries"], z.array(batterySchema));
}

export function getBattery(batteryId: number): Promise<z.infer<typeof batterySchema>> {
  return grocyRequest(["batteries", batteryId], batterySchema);
}

/** POST /batteries/{batteryId}/charge — track a charge cycle. */
export function chargeBattery(batteryId: number, input: { tracked_time?: string } = {}): Promise<undefined> {
  return grocyRequest(["batteries", batteryId, "charge"], z.undefined(), { method: "POST", body: input });
}

/** POST /batteries/charge-cycles/{chargeCycleId}/undo. */
export function undoBatteryChargeCycle(chargeCycleId: number): Promise<undefined> {
  return grocyRequest(["batteries", "charge-cycles", chargeCycleId, "undo"], z.undefined(), { method: "POST" });
}

/** GET /batteries/{batteryId}/printlabel. */
export function printBatteryLabel(batteryId: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["batteries", batteryId, "printlabel"], printResultSchema);
}
