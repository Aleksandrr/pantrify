import { z } from "zod";
import { grocyRequest } from "../client";
import { taskSchema } from "../schemas/misc";

/** Task operations (3). */

export function getTasks(): Promise<z.infer<typeof taskSchema>[]> {
  return grocyRequest(["tasks"], z.array(taskSchema));
}

/** POST /tasks/{taskId}/complete. */
export function completeTask(taskId: number, input: { done_time?: string } = {}): Promise<undefined> {
  return grocyRequest(["tasks", taskId, "complete"], z.undefined(), { method: "POST", body: input });
}

/** POST /tasks/{taskId}/undo. */
export function undoTask(taskId: number): Promise<undefined> {
  return grocyRequest(["tasks", taskId, "undo"], z.undefined(), { method: "POST" });
}
