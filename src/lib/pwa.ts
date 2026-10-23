/** Client-side PWA helpers (iteration #34, public profile). */

export const PURGE_API_CACHE_MESSAGE = "purge-api-cache" as const;

/**
 * Ask the active service worker to drop every pantrify-api-* cache.
 * Called on connection switch and on logout so cached Grocy payloads never
 * outlive the session that fetched them (privacy on shared machines).
 * Best-effort: no SW / no controller (fresh install) — nothing to purge.
 */
export function purgeApiCache(): void {
  if (typeof navigator === "undefined") return;
  try {
    navigator.serviceWorker?.controller?.postMessage({ type: PURGE_API_CACHE_MESSAGE });
  } catch {
    // postMessage on a terminating worker throws — the cache dies with it.
  }
}
