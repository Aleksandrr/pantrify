// @vitest-environment jsdom
// happy-dom теряет заголовки конструктора Request — а тестам origin-гейта #33
// нужны Origin/Sec-Fetch-Site (гочча категории DOMPurify из #31).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "../msw-server";

/** BFF proxy route — security regressions of iterations #30/#33 (RULES.md 7.1/7.2):
 * request-size cap (DAST/SAST finding #30), deny-by-default, key passthrough,
 * origin gate on state-changing methods (CSRF, DAST finding #33). */

vi.mock("@/lib/grocy/config", () => ({
  resolveConnection: vi.fn(),
  grocyApiUrl: (conn: { baseUrl: string }, segments: readonly string[], search: string) =>
    `${conn.baseUrl}/api/${segments.join("/")}${search}`,
}));

import { NextRequest } from "next/server";
import { GET, POST } from "@/app/api/grocy/[...path]/route";
import { resolveConnection } from "@/lib/grocy/config";
import { resetRateLimitsForTests } from "@/lib/rate-limit";

const mockResolve = vi.mocked(resolveConnection);

// happy-dom + MSW: перехватываются только same-origin запросы (origin окна =
// http://localhost:3000) — поэтому мокнутый upstream тоже живёт на этом origin:
// fetch() внутри route уходит в MSW-хендлер до какой-либо реальной сети.
const UPSTREAM = "http://localhost:3000";
const FIVE_MIB = 5 * 1024 * 1024;

function makeRequest(method: string, path: string, body?: BodyInit): NextRequest {
  return new NextRequest(`http://localhost:3000/api/grocy/${path}`, {
    method,
    ...(body !== undefined ? { body } : {}),
  });
}

const ctx = (path: string[]) => ({ params: Promise.resolve({ path }) });

beforeEach(() => {
  mockResolve.mockReset();
  resetRateLimitsForTests();
  delete process.env.RATE_LIMIT_PROXY_PER_5MINUTES;
});

describe("grocy BFF proxy", () => {
  it("forwards POST bodies to the resolved connection and returns upstream JSON", async () => {
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM, apiKey: "unit-test-key" },
      source: "cookie",
    });
    let seenBody = "";
    let seenKey = "";
    server.use(
      http.post(`${UPSTREAM}/api/qa`, async ({ request }) => {
        seenBody = await request.text();
        seenKey = request.headers.get("GROCY-API-KEY") ?? "";
        return HttpResponse.json({ ok: true });
      }),
    );

    const res = await POST(makeRequest("POST", "qa", JSON.stringify({ a: 1 })), ctx(["qa"]));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-grocy-status")).toBe("200");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(seenBody).toBe(JSON.stringify({ a: 1 }));
    expect(seenKey).toBe("unit-test-key");
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it("rejects an oversized body with 413 before anything is forwarded (no header trust)", async () => {
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM },
      source: "env",
    });
    let forwarded = false;
    server.use(
      http.post(`${UPSTREAM}/api/qa`, () => {
        forwarded = true;
        return HttpResponse.json({ ok: true });
      }),
    );

    const res = await POST(
      makeRequest("POST", "qa", "x".repeat(FIVE_MIB + 1024)),
      ctx(["qa"]),
    );
    expect(res.status).toBe(413);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "too_large" } });
    expect(forwarded).toBe(false);
  });

  it("stays deny-by-default: no resolved connection -> 503, nothing proxied", async () => {
    mockResolve.mockResolvedValue(null);
    const res = await GET(makeRequest("GET", "system/info"), ctx(["system", "info"]));
    expect(res.status).toBe(503);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "no_connection" } });
  });

  it("origin gate (#33): a cross-site Origin on POST is rejected with 403 before anything is forwarded", async () => {
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM },
      source: "env",
    });
    let forwarded = false;
    server.use(
      http.post(`${UPSTREAM}/api/qa`, () => {
        forwarded = true;
        return HttpResponse.json({ ok: true });
      }),
    );

    const forged = new NextRequest("http://localhost:3000/api/grocy/qa", {
      method: "POST",
      headers: { origin: "https://evil.example" },
      body: JSON.stringify({ a: 1 }),
    });
    const res = await POST(forged, ctx(["qa"]));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_origin" } });
    expect(forwarded).toBe(false);
  });

  it("origin gate (#33): Sec-Fetch-Site: cross-site is rejected even with a matching Origin", async () => {
    const forged = new NextRequest("http://localhost:3000/api/grocy/qa", {
      method: "POST",
      headers: { origin: "http://localhost:3000", "sec-fetch-site": "cross-site" },
      body: JSON.stringify({ a: 1 }),
    });
    const res = await POST(forged, ctx(["qa"]));
    expect(res.status).toBe(403);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("origin gate (#33): GET stays open (read-only, no CSRF surface), POST without browser headers passes", async () => {
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM },
      source: "env",
    });
    server.use(
      http.get(`${UPSTREAM}/api/qa`, () => HttpResponse.json({ ok: true })),
      http.post(`${UPSTREAM}/api/qa`, () => HttpResponse.json({ ok: true })),
    );

    // GET with a hostile Origin: still proxied — mutations are gated, reads are not.
    const hostileGet = new NextRequest("http://localhost:3000/api/grocy/qa", {
      method: "GET",
      headers: { origin: "https://evil.example" },
    });
    await expect(GET(hostileGet, ctx(["qa"]))).resolves.toMatchObject({ status: 200 });

    // POST without Origin/Sec-Fetch-Site (non-browser client) — passes.
    const plainPost = makeRequest("POST", "qa", JSON.stringify({ a: 1 }));
    await expect(POST(plainPost, ctx(["qa"]))).resolves.toMatchObject({ status: 200 });
  });

  it("rate limit (#34): 429 + Retry-After + no-store, nothing forwarded upstream", async () => {
    process.env.RATE_LIMIT_PROXY_PER_5MINUTES = "2";
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM },
      source: "env",
    });
    let forwarded = 0;
    server.use(
      http.get(`${UPSTREAM}/api/qa`, () => {
        forwarded += 1;
        return HttpResponse.json({ ok: true });
      }),
    );
    const headers = { "x-forwarded-for": "198.51.100.60" };
    const first = await GET(new NextRequest("http://localhost:3000/api/grocy/qa", { headers }), ctx(["qa"]));
    const second = await GET(new NextRequest("http://localhost:3000/api/grocy/qa", { headers }), ctx(["qa"]));
    const third = await GET(new NextRequest("http://localhost:3000/api/grocy/qa", { headers }), ctx(["qa"]));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(third.headers.get("cache-control")).toBe("no-store");
    expect(third.headers.get("x-grocy-status")).toBeNull(); // never forwarded
    await expect(third.json()).resolves.toMatchObject({ error: { code: "rate_limited" } });
    expect(forwarded).toBe(2);
    delete process.env.RATE_LIMIT_PROXY_PER_5MINUTES;
  });

  it("rate limit (#34): buckets are per client key — a different IP is unaffected", async () => {
    process.env.RATE_LIMIT_PROXY_PER_5MINUTES = "1";
    mockResolve.mockResolvedValue({
      connection: { baseUrl: UPSTREAM },
      source: "env",
    });
    server.use(http.get(`${UPSTREAM}/api/qa`, () => HttpResponse.json({ ok: true })));
    const ipA = new NextRequest("http://localhost:3000/api/grocy/qa", {
      headers: { "x-forwarded-for": "198.51.100.61" },
    });
    const ipAagain = new NextRequest("http://localhost:3000/api/grocy/qa", {
      headers: { "x-forwarded-for": "198.51.100.61" },
    });
    const ipB = new NextRequest("http://localhost:3000/api/grocy/qa", {
      headers: { "x-forwarded-for": "198.51.100.62" },
    });
    expect((await GET(ipA, ctx(["qa"]))).status).toBe(200);
    expect((await GET(ipAagain, ctx(["qa"]))).status).toBe(429);
    expect((await GET(ipB, ctx(["qa"]))).status).toBe(200);
    delete process.env.RATE_LIMIT_PROXY_PER_5MINUTES;
  });
});
