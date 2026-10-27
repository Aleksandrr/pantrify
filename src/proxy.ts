import { NextRequest, NextResponse } from "next/server";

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
 */

const isDev = process.env.NODE_ENV !== "production";

function buildCsp(nonce: string): string {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  const styleSrc = isDev
    ? "style-src 'self' 'unsafe-inline'"
    : "style-src 'self'; style-src-attr 'unsafe-inline'";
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
  matcher: [
    "/((?!_next/static|_next/image|icons/|favicon.ico|sw.js|manifest.webmanifest|robots.txt|offline.html|og-image.png).*)",
  ],
};
