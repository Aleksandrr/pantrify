import { z } from "zod";
import { grocyBlob, grocyRawText, grocyRequest } from "../client";

/** Files (3) and calendar (2) operations. */

/** GET /files/{group}/{fileName} — binary content. */
export function getFile(group: string, fileName: string): Promise<Blob> {
  return grocyBlob(["files", group, fileName]);
}

/** PUT /files/{group}/{fileName} — body: { file: base64 }. */
export function putFile(group: string, fileName: string, base64Content: string): Promise<undefined> {
  return grocyRequest(["files", group, fileName], z.undefined(), { method: "PUT", body: { file: base64Content } });
}

/** DELETE /files/{group}/{fileName}. */
export function deleteFile(group: string, fileName: string): Promise<undefined> {
  return grocyRequest(["files", group, fileName], z.undefined(), { method: "DELETE" });
}

/** GET /calendar/ical — iCal text export. */
export function getCalendarIcal(): Promise<string> {
  return grocyRawText(["calendar", "ical"]);
}

/** GET /calendar/ical/sharing-link. */
export function getCalendarSharingLink(): Promise<{ url: string }> {
  return grocyRequest(["calendar", "ical", "sharing-link"], z.object({ url: z.string() }));
}
