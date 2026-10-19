import { z } from "zod";
import { grocyBlob, grocyRawText, grocyRawUpload, grocyRequest } from "../client";

/** Files (3) and calendar (2) operations. File names are BASE64-encoded in
 *  the URL for GET, PUT and DELETE alike (verified live: plain names → 400). */

function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

/** GET /files/{group}/{fileName} — binary content. */
export function getFile(group: string, fileName: string): Promise<Blob> {
  return grocyBlob(["files", group, toBase64(fileName)]);
}

/**
 * PUT /files/{group}/{fileName} — the RAW file bytes as the request body
 * (application/octet-stream, written to disk as-is — no JSON/base64 wrapper).
 * Fails with 400 when the file already exists (fopen 'xb'): delete first to
 * replace. Delete-then-put is NOT done here to keep the operation honest.
 */
export function putFile(group: string, fileName: string, content: Blob | ArrayBuffer): Promise<undefined> {
  return grocyRawUpload(["files", group, toBase64(fileName)], content);
}

/** DELETE /files/{group}/{fileName}. */
export function deleteFile(group: string, fileName: string): Promise<undefined> {
  return grocyRequest(["files", group, toBase64(fileName)], z.undefined(), { method: "DELETE" });
}

/** GET /calendar/ical — iCal text export. */
export function getCalendarIcal(): Promise<string> {
  return grocyRawText(["calendar", "ical"]);
}

/** GET /calendar/ical/sharing-link. */
export function getCalendarSharingLink(): Promise<{ url: string }> {
  return grocyRequest(["calendar", "ical", "sharing-link"], z.object({ url: z.string() }));
}
