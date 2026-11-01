import type { NextRequest } from "next/server";

/**
 * Origin gate for state-changing endpoints (iteration #33, DAST finding CT-1).
 *
 * Threat (PAT: Cross-Site Request Forgery — "JSON POST - Simple Request"):
 * a cross-site page can fire a "simple" POST (text/plain / form / no preflight)
 * whose body is still parsed as JSON by the route. SameSite=Strict protects
 * existing cookies in transit, but does NOT stop the server from acting on
 * the request and setting a fresh cookie — a drive-by could reconfigure the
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
 *
 * Iteration #61 (preview edge): a reverse proxy that rewrites Host (platform
 * preview gateways, port-forwarding routers) makes the honest same-origin
 * request fail the Origin-vs-Host comparison — the browser's Origin carries
 * the public host, Host arrives as the internal one. Two accommodations,
 * neither of which widens the browser-facing CSRF surface:
 * - `Sec-Fetch-Site: same-origin` settles the question on its own: it is a
 *   forbidden header the BROWSER computes from initiator vs target origin
 *   (JS cannot set it), so "same-origin" is a browser-vouched not-CSRF
 *   verdict — the Host comparison below would only re-ask the same question
 *   with a proxy-mangled input. "same-site" / "none" stay under the Host
 *   check: a sibling subdomain (another app on the same eTLD+1) is still a
 *   cross-origin page.
 * - `X-Forwarded-Host` (first value of the chain) is accepted as the
 *   client-facing host — the nginx/Traefik convention for proxies that
 *   rewrite Host. Spoofing analysis: a cross-site page cannot attach it —
 *   "simple" form POSTs carry no custom headers, and a fetch() with a custom
 *   header trips a CORS preflight this app never approves; non-browser
 *   clients can spoof it, but they can spoof Host itself just the same — the
 *   gate was never about them.
 * - Default ports (`:443` / `:80`) are normalized away before comparing:
 *   gateways legitimately spell them out where the browser's Origin omits
 *   them.
 */
export function isTrustedOrigin(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "same-site" && site !== "none") {
    return false;
  }
  if (site === "same-origin") return true;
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
    const forwarded = req.headers.get("x-forwarded-host");
    const forwardedFirst =
      forwarded !== null ? (forwarded.split(",")[0] ?? "").trim().toLowerCase() : null;
    if (
      !hostMatches(originHost, requestHost) &&
      (forwardedFirst === null || forwardedFirst === "" || !hostMatches(originHost, forwardedFirst))
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Host-part comparison with default-port normalization (iteration #61):
 * "app.example:443" and "app.example" are the same host for an https origin.
 * A real custom port (`:8444`) is never stripped — it must match exactly.
 */
function hostMatches(originHost: string, requestHost: string): boolean {
  const a = originHost.toLowerCase();
  const b = requestHost.toLowerCase();
  if (a === b) return true;
  const stripDefaultPort = (host: string): string => host.replace(/:(443|80)$/, "");
  return stripDefaultPort(a) === stripDefaultPort(b);
}
