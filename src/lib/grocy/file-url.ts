/**
 * BFF URLs for Grocy file content. Grocy addresses files by the BASE64-encoded
 * file name — `/api/files/{group}/{base64(name)}` (verified live; plain or
 * URL-encoded names 404). `force_serve_as=picture` makes Grocy stream images
 * with an image content type; `best_fit_width` downscales server-side.
 */

function toBase64(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export type GrocyPictureGroup = "productpictures" | "recipepictures" | "userpictures";

export function grocyPictureUrl(
  group: GrocyPictureGroup,
  fileName: string,
  bestFitWidth?: number,
): string {
  const params = new URLSearchParams({ force_serve_as: "picture" });
  if (bestFitWidth !== undefined) params.set("best_fit_width", String(bestFitWidth));
  return `/api/grocy/files/${group}/${toBase64(fileName)}?${params.toString()}`;
}

/**
 * BFF URL for non-picture files (equipment manuals, PDFs). No
 * `force_serve_as`: Grocy streams with the detected content type and the
 * browser renders PDFs inline; the BFF enforces its 5 MiB cap.
 */
export function grocyFileUrl(group: string, fileName: string): string {
  return `/api/grocy/files/${group}/${toBase64(fileName)}`;
}

/** Avatar URL (userpictures group) — server-side downscale via best_fit_width. */
export function grocyAvatarUrl(fileName: string, bestFitWidth = 128): string {
  return grocyPictureUrl("userpictures", fileName, bestFitWidth);
}
