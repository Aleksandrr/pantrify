import { z } from "zod";
import { grocyRequest } from "../client";
import { choreSchema } from "../schemas/misc";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Chore operations (7). */

export function getChores(): Promise<z.infer<typeof choreSchema>[]> {
  return grocyRequest(["chores"], z.array(choreSchema));
}

export function getChore(choreId: number): Promise<z.infer<typeof choreSchema>> {
  return grocyRequest(["chores", choreId], choreSchema);
}

/** POST /chores/{choreId}/execute. */
export function executeChore(
  choreId: number,
  input: { tracked_time?: string; done_by?: number; skipped?: boolean } = {},
): Promise<Record<string, unknown>> {
  return grocyRequest(["chores", choreId, "execute"], z.record(z.string(), z.unknown()), {
    method: "POST",
    body: input,
  });
}

/** POST /chores/executions/{executionId}/undo. */
export function undoChoreExecution(executionId: number): Promise<undefined> {
  return grocyRequest(["chores", "executions", executionId, "undo"], z.undefined(), { method: "POST" });
}

/** POST /chores/executions/calculate-next-assignments. */
export function calculateNextChoreAssignments(): Promise<undefined> {
  return grocyRequest(["chores", "executions", "calculate-next-assignments"], z.undefined(), { method: "POST" });
}

/** POST /chores/{choreIdToKeep}/merge/{choreIdToRemove}. */
export function mergeChores(choreIdToKeep: number, choreIdToRemove: number): Promise<undefined> {
  return grocyRequest(["chores", choreIdToKeep, "merge", choreIdToRemove], z.undefined(), { method: "POST" });
}

/** GET /chores/{choreId}/printlabel. */
export function printChoreLabel(choreId: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["chores", choreId, "printlabel"], printResultSchema);
}
