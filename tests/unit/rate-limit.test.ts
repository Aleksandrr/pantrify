import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  clientKey,
  connectionLimitPerMinute,
  hitRateLimit,
  proxyLimitPer5Minutes,
  resetRateLimitsForTests,
} from "@/lib/rate-limit";

beforeEach(() => {
  resetRateLimitsForTests();
  delete process.env.RATE_LIMIT_CONNECTION_PER_MINUTE;
  delete process.env.RATE_LIMIT_PROXY_PER_5MINUTES;
});

afterEach(() => {
  delete process.env.RATE_LIMIT_CONNECTION_PER_MINUTE;
  delete process.env.RATE_LIMIT_PROXY_PER_5MINUTES;
});

describe("clientKey (X-Forwarded-For trust model)", () => {
  it("uses the LAST entry — the one our trusted proxy appended", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9, 198.51.100.7" });
    expect(clientKey(headers)).toBe("198.51.100.7");
  });
  it("single entry (Caddy replace-mode) is used as-is", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });
    expect(clientKey(headers)).toBe("203.0.113.9");
  });
  it("absent header falls back to the shared direct bucket", () => {
    expect(clientKey(new Headers())).toBe("direct");
  });
  it("empty/garbage entries are skipped", () => {
    const headers = new Headers({ "x-forwarded-for": " , , 203.0.113.9 , " });
    expect(clientKey(headers)).toBe("203.0.113.9");
    expect(clientKey(new Headers({ "x-forwarded-for": "   " }))).toBe("direct");
  });
});

describe("hitRateLimit sliding window", () => {
  it("allows up to the limit and rejects the next request", () => {
    for (let i = 0; i < 5; i += 1) {
      expect(hitRateLimit("k", 5, 60_000).allowed).toBe(true);
    }
    const denied = hitRateLimit("k", 5, 60_000);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSec).toBeLessThanOrEqual(60);
  });

  it("buckets are independent", () => {
    for (let i = 0; i < 3; i += 1) hitRateLimit("a", 3, 60_000);
    expect(hitRateLimit("a", 3, 60_000).allowed).toBe(false);
    expect(hitRateLimit("b", 3, 60_000).allowed).toBe(true);
  });

  it("window expiry releases the bucket (real clock, 60ms window)", async () => {
    for (let i = 0; i < 2; i += 1) hitRateLimit("w", 2, 60);
    expect(hitRateLimit("w", 2, 60).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 70));
    expect(hitRateLimit("w", 2, 60).allowed).toBe(true);
  });

  it("retry-after counts down to the oldest stamp", async () => {
    hitRateLimit("r", 1, 120);
    await new Promise((r) => setTimeout(r, 40));
    const denied = hitRateLimit("r", 1, 120);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterSec).toBe(1); // ~80ms left, clamped up to 1s
  });
});

describe("env knobs (read per call)", () => {
  it("defaults: connection 10/min, proxy 600/5min", () => {
    expect(connectionLimitPerMinute()).toBe(10);
    expect(proxyLimitPer5Minutes()).toBe(600);
  });
  it("overrides are honored", () => {
    process.env.RATE_LIMIT_CONNECTION_PER_MINUTE = "3";
    process.env.RATE_LIMIT_PROXY_PER_5MINUTES = "42";
    expect(connectionLimitPerMinute()).toBe(3);
    expect(proxyLimitPer5Minutes()).toBe(42);
  });
  it("garbage values fall back to defaults", () => {
    process.env.RATE_LIMIT_CONNECTION_PER_MINUTE = "abc";
    process.env.RATE_LIMIT_PROXY_PER_5MINUTES = "-5";
    expect(connectionLimitPerMinute()).toBe(10);
    expect(proxyLimitPer5Minutes()).toBe(600);
  });
});
