import { NextRequest, NextResponse } from "next/server";
import { STYLE_ELEMENT_HASHES } from "@/lib/csp";

/**
 * Per-request CSP with a nonce (OWASP A02 hardening, iteration #2).
 *
 * The CSP is set both on the request headers (so Next.js picks up the nonce and
 * stamps it onto every script tag it renders) and on the response. Production
 * script-src is `nonce + strict-dynamic` — no `unsafe-inline`. Dev keeps
 * `unsafe-eval`/`unsafe-inline` for HMR and React refresh.
 *
 * Static assets are matched out to avoid burning a nonce on them.
 *
 * Renamed middleware.ts → proxy.ts in iteration #48: Next.js 16 deprecated the
 * "middleware" file convention (build warning suggested the @next/codemod
 * middleware-to-proxy). Same API, same matcher — only the file/export name
 * changed, the CSP behavior is byte-identical.
 *
 * Iteration #50 — closing the two ZAP 10055 Medium findings of audit #46:
 * • `img-src` lost its `https:` wildcard: every Grocy image is served by the
 *   same-origin BFF (/api/grocy/files/…, lib/grocy/file-url.ts) — the
 *   wildcard was dead legacy, remote origins are no longer loadable at all.
 * • `style-src` lost its blanket `unsafe-inline` and split: style ATTRIBUTES
 *   stay allowed (style-src-attr — React/Radix inline styles), style
 *   ELEMENTS are now restricted to external sheets (style-src-elem falls
 *   back to style-src 'self'): the prod build ships CSS as <link> files, so
 *   an injected <style> tag no longer executes. Dev keeps the blanket
 *   unsafe-inline — style-loader injects <style> tags in HMR builds.
 *
 * Iteration #54 — pinning the three LEGITIMATE library <style> injections
 * (sonner ×2, next-themes ×1) by sha256 so the browser console stays
 * violation-free without re-opening `unsafe-inline`; hashes live in
 * src/lib/csp.ts with an upgrade guard test. The theme-init <script> of
 * next-themes gets the request nonce via the ThemeProvider `nonce` prop
 * (plumbed from page.tsx through the roots) instead of being blocked by
 * `script-src 'nonce-…' 'strict-dynamic'`.
 *
 * Iteration #59 — style-src gains the per-request nonce: the dynamic
 * scroll-lock <style> sheets of react-remove-scroll / -bar (every Radix
 * modal dialog) embed the user's scrollbar width, so hashes can never cover
 * them; Providers publishes the same nonce to get-nonce and their injector
 * stamps it on the tag (see components/providers.tsx).
 */

const isDev = process.env.NODE_ENV !== "production";

/**
 * Method allowlist (iteration #54, ZAP max-profile finding): anything outside
 * the methods the app actually serves is rejected at the EDGE with a clean
 * 405 + Allow — Next.js core otherwise answers exotic verbs erratically
 * (TRACE → bare 500 "HTTP method is unsupported" from the undici Request
 * constructor, PATCH on pages → a rendered 200). The BFF route keeps its own
 * stricter per-route allowlist (#30); this guard covers every routed path.
 */
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "OPTIONS"]);

function methodNotAllowed(): NextResponse {
  return new NextResponse(null, {
    status: 405,
    headers: {
      Allow: "GET, HEAD, POST, PUT, DELETE, OPTIONS",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function buildCsp(nonce: string): string {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  // Iteration #59: style-src now carries the per-request nonce TOO. The
  // scroll-lock <style> injections of react-remove-scroll / -bar (Radix
  // modal dialogs) stamp their tags with the nonce published by Providers
  // (get-nonce) — but a nonce is only honored when the directive itself
  // lists one; without it the browser treated the tag as plain inline and
  // blocked it (live repro: securitypolicyviolation style-src-elem). The
  // three library hashes (sonner ×2, next-themes) stay: those inject
  // WITHOUT a nonce. Same strength as script-src: per-request random nonce.
  const styleSrc = isDev
    ? "style-src 'self' 'unsafe-inline'"
    : `style-src 'self' 'nonce-${nonce}' ${STYLE_ELEMENT_HASHES.join(" ")}; style-src-attr 'unsafe-inline'`;
  return [
    "default-src 'self'",
    scriptSrc,
    styleSrc,
    "img-src 'self' blob: data:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "media-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

export function proxy(request: NextRequest): NextResponse {
  if (!ALLOWED_METHODS.has(request.method)) return methodNotAllowed();
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildCsp(nonce);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  // Static assets are matched out to avoid burning a per-request nonce on
  // them — they carry STATIC CSPs from next.config.ts instead (iteration
  // #71: a prod header audit behind the nginx edge flagged the whole class
  // "CSP Header Not Set" on exactly these responses). The 1:1 mapping
  // exclusion → static CSP record is enforced by
  // tests/unit/csp-static-assets.test.ts — extend it together with this
  // matcher, never alone.
  matcher: [
    "/((?!_next/static|_next/image|icons/|favicon.ico|sw.js|manifest.webmanifest|robots.txt|offline.html|og-image.png).*)",
  ],
};
