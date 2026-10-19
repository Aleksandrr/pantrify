import { z } from "zod";
import { grocyRequest } from "../client";
import {
  choreCurrentSchema,
  choreDetailSchema,
  choreLogSchema,
  choreObjectSchema,
} from "../schemas/household";

const printResultSchema = z.looseObject({ result: z.string().optional() });

/** Chore operations. Contracts verified live (demo 4.7.1, gotchas.md №19+). */

/** GET /chores — server-calculated current state for every chore. */
export function getChores(): Promise<z.infer<typeof choreCurrentSchema>[]> {
  return grocyRequest(["chores"], z.array(choreCurrentSchema));
}

/** GET /chores/{choreId} — object row plus schedule detail (tracked_count, averages). */
export function getChore(choreId: number): Promise<z.infer<typeof choreDetailSchema>> {
  return grocyRequest(["chores", choreId], choreDetailSchema);
}

/** POST /chores/{choreId}/execute — returns the created chores_log row. */
export function executeChore(
  choreId: number,
  input: { tracked_time?: string; done_by?: number; skipped?: boolean } = {},
): Promise<z.infer<typeof choreLogSchema>> {
  return grocyRequest(["chores", choreId, "execute"], choreLogSchema, {
    method: "POST",
    body: input,
  });
}

/** POST /chores/executions/{executionId}/undo — 204; already undone → 400 with error_message. */
export function undoChoreExecution(executionId: number): Promise<undefined> {
  return grocyRequest(["chores", "executions", executionId, "undo"], z.undefined(), { method: "POST" });
}

/**
 * POST /chores/executions/calculate-next-assignments — recalculates
 * `next_execution_assigned_to_user_id`. With `choreId` only that chore,
 * without it every chore (ChoresApiController reads an optional body
 * `chore_id`; the stock UI always sends the single-chore form after saves
 * and reschedules — tracking executions recalculates server-side anyway).
 */
export function calculateNextChoreAssignments(choreId?: number): Promise<undefined> {
  return grocyRequest(["chores", "executions", "calculate-next-assignments"], z.undefined(), {
    method: "POST",
    body: choreId !== undefined ? { chore_id: choreId } : {},
  });
}

/** POST /chores/{choreIdToKeep}/merge/{choreIdToRemove}. */
export function mergeChores(choreIdToKeep: number, choreIdToRemove: number): Promise<undefined> {
  return grocyRequest(["chores", choreIdToKeep, "merge", choreIdToRemove], z.undefined(), { method: "POST" });
}

/** GET /chores/{choreId}/printlabel. */
export function printChoreLabel(choreId: number): Promise<z.infer<typeof printResultSchema>> {
  return grocyRequest(["chores", choreId, "printlabel"], printResultSchema);
}

// ─── Generic-entity access (/objects) with typed schemas ────────────────────

/** All chore rows (editable shape) — /objects/chores. */
export function getChoreObjects(): Promise<z.infer<typeof choreObjectSchema>[]> {
  return grocyRequest(["objects", "chores"], z.array(choreObjectSchema));
}

export function createChore(body: Record<string, unknown>): Promise<{ created_object_id: number }> {
  return grocyRequest(["objects", "chores"], z.object({ created_object_id: z.coerce.number() }), {
    method: "POST",
    body,
  });
}

export function updateChore(choreId: number, body: Record<string, unknown>): Promise<undefined> {
  return grocyRequest(["objects", "chores", choreId], z.undefined(), { method: "PUT", body });
}

export function deleteChore(choreId: number): Promise<undefined> {
  return grocyRequest(["objects", "chores", choreId], z.undefined(), { method: "DELETE" });
}

/**
 * GET /objects/chores_log — newest first. Params verified live:
 * `query[]=chore_id=N` filters, `order=tracked_time:desc` sorts (the sort
 * direction lives INSIDE the order value, there is no separate sort param),
 * `limit` is a scalar (`limit[]=N` degrades to 1 row — intval(array) === 1).
 */
export function getChoreLog(
  filter: { choreId?: number; limit?: number } = {},
): Promise<z.infer<typeof choreLogSchema>[]> {
  const query: Record<string, string | number | readonly string[]> = { order: "tracked_time:desc" };
  if (filter.choreId !== undefined) query["query[]"] = [`chore_id=${filter.choreId}`];
  if (filter.limit !== undefined) query.limit = filter.limit;
  return grocyRequest(["objects", "chores_log"], z.array(choreLogSchema), { query });
}
