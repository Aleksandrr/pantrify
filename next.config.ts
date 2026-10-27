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
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;
