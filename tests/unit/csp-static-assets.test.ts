import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { NextConfig } from "next";

/**
 * Static-asset CSP coverage (iteration #71).
 *
 * A prod header audit behind the nginx edge (https://alir-01.asuscomm.com:8444)
 * flagged "Content Security Policy Header Not Set" on the static routes the
 * nonce-CSP matcher of src/proxy.ts deliberately excludes: HTML/API answers
 * carried the nonce policy, sw.js / manifest.webmanifest / robots.txt /
 * icons/* / _next/* did not carry anything.
 *
 * The fix ships static CSPs from next.config.ts headers(). This suite pins
 * the contract 1:1: EVERY exclusion of the proxy matcher MUST have a static
 * CSP record in next.config — a future matcher extension without a matching
 * record turns the suite red BEFORE the next audit flags it in production.
 */

/** matcher exclusion (src/proxy.ts) → next.config headers() source. */
const EXCLUSION_TO_SOURCE: Record<string, string> = {
  "_next/static": "/_next/static/:path*",
  "_next/image": "/_next/image/:path*",
  "icons/": "/icons/:path*",
  "favicon.ico": "/favicon.ico",
  "sw.js": "/sw.js",
  "manifest.webmanifest": "/manifest.webmanifest",
  "robots.txt": "/robots.txt",
  "offline.html": "/offline.html",
  "og-image.png": "/og-image.png",
};

function matcherExclusions(): string[] {
  const source = readFileSync(resolve(process.cwd(), "src/proxy.ts"), "utf8");
  const match = source.match(/matcher:\s*\[\s*"\/\(\(\?!(.*?)\)\.\*\)"/);
  expect(match, "src/proxy.ts: matcher pattern not found or restructured").toBeTruthy();
  const inner = match![1] as string;
  return inner.split("|").map((s) => s.trim());
}

type HeaderRecord = { source: string; headers: { key: string; value: string }[] };

async function headerRecords(): Promise<HeaderRecord[]> {
  const config = (await import("../../next.config")).default as NextConfig;
  const headers = await config.headers?.();
  expect(headers, "next.config.ts: headers() returned nothing").toBeTruthy();
  return headers as HeaderRecord[];
}

function cspOf(records: HeaderRecord[], source: string): string | undefined {
  return records.find((r) => r.source === source)?.headers.find((h) => h.key === "Content-Security-Policy")?.value;
}

const STATIC_CSP = "default-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const SW_CSP = "default-src 'self'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'";

describe("Static-asset CSP coverage mirrors the proxy matcher (iteration #71)", () => {
  it("the matcher excludes exactly the documented set — nothing unaccounted for", () => {
    const exclusions = matcherExclusions();
    const unknown = exclusions.filter((e) => !(e in EXCLUSION_TO_SOURCE));
    expect(
      unknown,
      `new matcher exclusion(s) without static-CSP coverage: [${unknown.join(", ")}] — add the record to next.config.ts headers() and to EXCLUSION_TO_SOURCE here`,
    ).toEqual([]);
    expect(exclusions).toHaveLength(Object.keys(EXCLUSION_TO_SOURCE).length);
  });

  it("every matcher exclusion has a Content-Security-Policy record in next.config", async () => {
    const records = await headerRecords();
    for (const [exclusion, source] of Object.entries(EXCLUSION_TO_SOURCE)) {
      const csp = cspOf(records, source);
      expect(csp, `${source} (matcher exclusion "${exclusion}"): no CSP record — a header scan will flag it`).toBeTruthy();
    }
  });

  it("inert assets get the strictest static policy; nothing unsafe sneaks in", async () => {
    const records = await headerRecords();
    for (const source of Object.values(EXCLUSION_TO_SOURCE)) {
      if (source === "/sw.js" || source === "/offline.html") continue;
      const csp = cspOf(records, source);
      expect(csp, `${source}: CSP record missing`).toBe(STATIC_CSP);
      expect(csp, `${source}: unsafe-* in a static asset policy`).not.toMatch(/unsafe-/);
    }
  });

  it("sw.js keeps a WORKER-VIABLE policy (default-src 'self') — 'none' would kill the offline shell", async () => {
    const records = await headerRecords();
    const csp = cspOf(records, "/sw.js");
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toContain("default-src 'none'");
    expect(csp).not.toMatch(/unsafe-/);
    // The pre-existing sw.js headers (iteration #52/#71) stay in the same record.
    const sw = records.find((r) => r.source === "/sw.js")?.headers ?? [];
    expect(sw.find((h) => h.key === "Cache-Control")?.value).toBe("no-cache, no-store, must-revalidate");
    expect(sw.find((h) => h.key === "Service-Worker-Allowed")?.value).toBe("/");
  });

  it("offline.html stays hash-locked (iteration #52): default-src 'none' + two sha256 pins", async () => {
    const records = await headerRecords();
    const csp = cspOf(records, "/offline.html");
    expect(csp).toBeTruthy();
    expect(csp).toContain("default-src 'none'");
    expect(csp?.match(/'sha256-[^']+'/g)?.length ?? 0, "offline.html CSP: expected the style+script sha256 pins").toBeGreaterThanOrEqual(2);
    expect(csp).not.toMatch(/unsafe-/);
  });

  it("the static policies are exactly the two documented constants", async () => {
    const records = await headerRecords();
    expect(cspOf(records, "/manifest.webmanifest")).toBe(STATIC_CSP);
    expect(cspOf(records, "/sw.js")).toBe(SW_CSP);
  });
});
