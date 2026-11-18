import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { NextConfig } from "next";

// Single source of truth for the app version (RULES.md 11.1) — surfaced to the
// client through NEXT_PUBLIC_APP_VERSION.
const version = (() => {
  try {
    return readFileSync("VERSION", "utf8").trim();
  } catch {
    return "0.0.0";
  }
})();

// Security headers (OWASP A02). CSP is issued per-request with a nonce by
// src/proxy.ts — see ADR-0004.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

// Iteration #52 (ZAP max-profile): static hash-locked CSP for /offline.html.
// Extracts the inline <style> and <script> blocks from the served file and
// pins them by sha256 — no 'unsafe-inline', no external fetches possible.
// Throws (and fails the build) if the page is restructured without blocks.
function inlineBlock(html: string, tag: "style" | "script"): string {
  const match = html.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  const content = match?.[1] ?? "";
  if (content.trim().length === 0) {
    throw new Error(
      `offline.html: expected a non-empty inline <${tag}> block for the hash-locked CSP — restructure or update next.config.ts`,
    );
  }
  return content;
}

// Iteration #71 (prod header-audit finding "CSP Header Not Set", observed
// behind the nginx edge on https://alir-01.asuscomm.com:8444): EVERY response
// the app serves carries a CSP. The per-request nonce-CSP of src/proxy.ts
// covers all routed HTML/API paths, but its matcher deliberately excludes
// static assets (burning a per-request nonce on them is pointless) — those
// responses used to ship without any CSP, which header scanners flag on the
// whole class. Static routes get a STATIC CSP instead (no nonce, computed
// once at build time):
//  - /sw.js is the only EXECUTABLE asset in the set: the CSP header of a
//    worker script becomes the policy of its own global scope, so it must
//    keep allowing the same-origin fetches the offline shell performs
//    (network-first /api/grocy/* cache, navigate fallback to offline.html)
//    — default-src 'self'.
//  - every other asset (manifest, icons, robots.txt, images, _next/*) is
//    inert unless opened as a top-level document, where 'none' is the
//    strictest policy a scanner can observe — and a safe one: none of them
//    loads subresources.
// The 1:1 correspondence matcher-exclusion → CSP record is enforced by
// tests/unit/csp-static-assets.test.ts (a new exclusion without a CSP turns
// the suite red instead of shipping a finding to the next audit).
const staticAssetCsp = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const serviceWorkerCsp = "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'";

const offlineCsp = (() => {
  try {
    const html = readFileSync("public/offline.html", "utf8");
    const hash = (tag: "style" | "script") =>
      `'sha256-${createHash("sha256").update(inlineBlock(html, tag)).digest("base64")}'`;
    return [
      "default-src 'none'",
      `style-src ${hash("style")}`,
      `script-src ${hash("script")}`,
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join("; ");
  } catch (err) {
    throw new Error(`offline.html CSP could not be derived: ${(err as Error).message}`);
  }
})();

const nextConfig: NextConfig = {
  output: "standalone",
  reactStrictMode: true,
  // Iteration #50: the X-Powered-By header (ZAP 10037, Low) is off — the
  // server no longer advertises its framework to every response.
  poweredByHeader: false,
  turbopack: {
    // Portable build root (iteration #48): must resolve in ANY environment —
    // the Docker builder runs from WORKDIR /app, the sandbox from its own
    // project dir. A hardcoded absolute path broke `docker compose build`
    // with "failed to canonicalize path /home/z/my-project" because Turbopack
    // canonicalizes the configured root before every build. `process.cwd()`
    // is the project directory in both contexts (next dev / next build are
    // always launched from the package root).
    root: process.cwd(),
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  env: {
    NEXT_PUBLIC_APP_VERSION: version,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // sw.js: no-cache (SW updates must be discovered) + its own worker-
        // scope CSP (iteration #71 — see serviceWorkerCsp above: same-origin
        // fetches for the offline shell stay allowed, everything else is
        // denied; a blanket default-src 'none' here would kill the offline
        // cache silently).
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Security-Policy", value: serviceWorkerCsp },
        ],
      },
      // Iteration #71 — static-asset CSP records (staticAssetCsp): each one
      // mirrors a matcher exclusion of src/proxy.ts. favicon.ico is listed in
      // the matcher even though the file is absent today (icons/favicon-96.png
      // serves the role) — the record stays for the day it appears.
      ...[
        "/manifest.webmanifest",
        "/robots.txt",
        "/og-image.png",
        "/favicon.ico",
        "/icons/:path*",
        "/_next/static/:path*",
        "/_next/image/:path*",
      ].map((source) => ({
        source,
        headers: [{ key: "Content-Security-Policy", value: staticAssetCsp }],
      })),
      {
        // Iteration #52 (ZAP max-profile, 10038 + 10055): offline.html is served
        // verbatim from public/ and is deliberately excluded from the nonce-CSP
        // matcher in src/proxy.ts (a static file cannot carry a per-request
        // nonce). Instead it gets a static, hash-locked CSP: the page loads
        // ZERO external resources (inline <style>, inline SVG, one inline
        // <script>) and stays self-contained for offline display. Hashes are
        // computed FROM THE FILE AT BUILD TIME — any edit to offline.html
        // automatically re-hashes on the next build; a restructured page
        // (missing style/script block) fails the build loudly instead of
        // silently shipping a broken policy. frame-ancestors/form-action do
        // not fall back to default-src, so they are pinned explicitly.
        // sw.js / manifest.webmanifest are non-HTML (rules 10038/10055 do not
        // apply).
        source: "/offline.html",
        headers: [
          {
            key: "Content-Security-Policy",
            value: offlineCsp,
          },
        ],
      },
    ];
  },
};

export default nextConfig;
