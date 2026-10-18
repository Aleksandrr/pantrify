import { z } from "zod";
import { grocyRequest } from "../client";
import { taskCategorySchema, taskObjectSchema } from "../schemas/household";
import { taskSchema } from "../schemas/misc";

/** Task operations. /api/tasks hides done tasks (verified live) — the UI reads
 *  /objects/tasks instead; this endpoint stays covered for API parity. */

/** GET /tasks — only *not done* tasks, enriched with category/user objects. */
export function getTasks(): Promise<z.infer<typeof taskSchema>[]> {
  return grocyRequest(["tasks"], z.array(taskSchema));
}

/** POST /tasks/{taskId}/complete — 204. */
export function completeTask(taskId: number, input: { done_time?: string } = {}): Promise<undefined> {
  return grocyRequest(["tasks", taskId, "complete"], z.undefined(), { method: "POST", body: input });
}

/** POST /tasks/{taskId}/undo — 204. */
export function undoTask(taskId: number): Promise<undefined> {
  return grocyRequest(["tasks", taskId, "undo"], z.undefined(), { method: "POST" });
}

// ─── Generic-entity access (/objects) with typed schemas ────────────────────

/** All task rows including done ones — /objects/tasks. */
export function getTaskObjects(): Promise<z.infer<typeof taskObjectSchema>[]> {
  return grocyRequest(["objects", "tasks"], z.array(taskObjectSchema));
}

export function createTask(body: Record<string, unknown>): Promise<{ created_object_id: number }> {
  return grocyRequest(["objects", "tasks"], z.object({ created_object_id: z.coerce.number() }), {
    method: "POST",
    body,
  });
}

export function updateTask(taskId: number, body: Record<string, unknown>): Promise<undefined> {
  return grocyRequest(["objects", "tasks", taskId], z.undefined(), { method: "PUT", body });
}

export function deleteTask(taskId: number): Promise<undefined> {
  return grocyRequest(["objects", "tasks", taskId], z.undefined(), { method: "DELETE" });
}

/** GET /objects/task_categories. */
export function getTaskCategories(): Promise<z.infer<typeof taskCategorySchema>[]> {
  return grocyRequest(["objects", "task_categories"], z.array(taskCategorySchema));
}

export function createTaskCategory(body: Record<string, unknown>): Promise<{ created_object_id: number }> {
  return grocyRequest(["objects", "task_categories"], z.object({ created_object_id: z.coerce.number() }), {
    method: "POST",
    body,
  });
}

export function updateTaskCategory(categoryId: number, body: Record<string, unknown>): Promise<undefined> {
  return grocyRequest(["objects", "task_categories", categoryId], z.undefined(), { method: "PUT", body });
}

export function deleteTaskCategory(categoryId: number): Promise<undefined> {
  return grocyRequest(["objects", "task_categories", categoryId], z.undefined(), { method: "DELETE" });
}
