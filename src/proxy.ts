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
 */

const isDev = process.env.NODE_ENV !== "production";

function buildCsp(nonce: string): string {
  const scriptSrc = isDev
    ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'"
    : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'`;
  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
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
