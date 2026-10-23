import type { NextRequest } from "next/server";

/**
 * Origin gate for state-changing endpoints (iteration #33, DAST finding CT-1).
 *
 * Threat (PAT: Cross-Site Request Forgery — "JSON POST - Simple Request"):
 * a cross-site page can fire a "simple" POST (text/plain / form / no preflight)
 * whose body is still parsed as JSON by the route. SameSite=Strict protects
 * existing cookies in transit, but does NOT stop the server from acting on the
 * request and setting a fresh cookie — a drive-by could reconfigure the
 * victim's Grocy connection (confused deputy).
 *
 * Rules (OWASP CSRF Cheat Sheet — "Verifying the Origin Header"):
 * - `Sec-Fetch-Site` (Fetch Metadata, baseline 2020+): same-origin / same-site /
 *   none are trusted; cross-site is a forged request -> reject.
 * - `Origin`, when present, must match the request host (host part, not the
 *   full origin: behind a TLS-terminating proxy the schemes legitimately
 *   differ, the host must not).
 * - Neither header present (curl / tests / server-to-server) is allowed:
 *   browsers always attach them to cross-site state-changing requests.
 * - `Origin: null` (sandboxed iframe / opaque origin) is rejected: the app
 *   itself never sends it (fail secure).
 */
export function isTrustedOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "same-site" && site !== "none") {
    return false;
  }
  const origin = req.headers.get("origin");
  if (origin !== null) {
    if (origin === "null") return false;
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      return false;
    }
    const requestHost = req.headers.get("host") ?? req.nextUrl.host;
    if (originHost !== requestHost) return false;
  }
  return true;
}
