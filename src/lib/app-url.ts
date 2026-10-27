/**
 * PUBLIC_APP_URL (iteration #48): the externally reachable origin of this
 * deployment, e.g. "https://pantrify.example" or "http://192.168.1.20:3000".
 *
 * QR labels embed an absolute deep link built from it, so a code scanned
 * OUTSIDE the app (phone camera) opens the record in a plain browser —
 * not only through the in-app scanner. The value is read on the SERVER at
 * request time (page.tsx) and passed down as a prop: runtime-configurable
 * in Docker (compose `environment:`), never baked into the bundle at build
 * time like NEXT_PUBLIC_* would be.
 *
 * Unset / empty / malformed → null → QR generation falls back to the legacy
 * `kladovaya://asset/…` scheme, and the parser keeps accepting BOTH forms,
 * so already-printed labels keep working after the upgrade.
 */

const URL_LIKE = /^https?:\/\/[^\s/]+/i;

/** Trim, validate the http(s) origin shape and drop trailing slashes. */
export function normalizePublicAppUrl(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0 || !URL_LIKE.test(trimmed)) return null;
  // The origin may legally carry a port; anything after the host (a path or
  // query from a careless paste) is accepted as-is — the deep link simply
  // appends its own query string, and URLSearchParams handles the merge.
  return trimmed.replace(/\/+$/, "");
}
