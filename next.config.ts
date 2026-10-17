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
// src/middleware.ts — see ADR-0004.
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
  turbopack: {
    root: "/home/z/my-project",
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
