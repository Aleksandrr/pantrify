// @vitest-environment jsdom
// happy-dom теряет заголовки конструктора Request (гочча #33) — jsdom обязателен.
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { NextRequest } from "next/server";
import { resetRateLimitsForTests } from "@/lib/rate-limit";
import { POST, DELETE } from "@/app/api/connection/route";
import { lookup } from "node:dns/promises";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async () => {
    throw new Error("ENOTFOUND");
  }),
}));

// dns.lookup перегружен: ReturnType vi.mocked берёт последнюю перегрузку
// (одиночный LookupAddress) — каст к Mock с пермиссивными сигнатурами.
const lookupMock = vi.mocked(lookup) as unknown as Mock;

process.env.SESSION_SECRET = "a".repeat(64);

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

function makeRequest(body: string, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost:3000/api/connection", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  resetRateLimitsForTests();
  lookupMock.mockReset();
  lookupMock.mockImplementation(async () => {
    throw new Error("ENOTFOUND");
  });
  delete process.env.RATE_LIMIT_CONNECTION_PER_MINUTE;
  delete process.env.ALLOW_PRIVATE_GROCY;
  delete process.env.DEMO_MODE;
  delete process.env.GROCY_BASE_URL;
});

afterEach(() => {
  delete process.env.RATE_LIMIT_CONNECTION_PER_MINUTE;
  delete process.env.ALLOW_PRIVATE_GROCY;
  delete process.env.DEMO_MODE;
  delete process.env.GROCY_BASE_URL;
});

describe("connection route — SSRF guard (iteration #34, A01)", () => {
  it("rejects loopback targets with 400 forbidden_target and NEVER fetches", async () => {
    const res = await POST(makeRequest(JSON.stringify({ url: "http://127.0.0.1:9999" })));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_target" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects cloud metadata / private ranges / IPv6 loopback before any fetch", async () => {
    for (const url of [
      "http://169.254.169.254/latest/meta-data/",
      "http://10.0.0.1/",
      "http://172.16.0.1/",
      "http://192.168.1.1/",
      "http://100.64.0.1/",
      "http://[::1]:3000/",
      "http://[fe80::1]/",
      "http://0.0.0.0/",
    ]) {
      const res = await POST(makeRequest(JSON.stringify({ url })));
      expect(res.status, url).toBe(400);
      await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_target" } });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks hostnames that RESOLVE into private space (DNS path)", async () => {
    lookupMock.mockResolvedValue([{ address: "10.0.0.7", family: 4 }]);
    const res = await POST(makeRequest(JSON.stringify({ url: "https://rebind.example.com" })));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_target" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("public targets still pass and get a sealed cookie", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ grocy_version: { Version: "4.7.1" } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
    const res = await POST(makeRequest(JSON.stringify({ url: "https://demo.grocy.info" })));
    expect(res.status).toBe(200);
    const cookie = res.headers.getSetCookie()[0] ?? "";
    expect(cookie).toContain("pantrify-conn=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toMatch(/SameSite=strict/i);
    // no x-forwarded-proto -> plain HTTP request -> no Secure flag
    expect(cookie).not.toMatch(/;\s*secure/i);
  });

  it("ALLOW_PRIVATE_GROCY=true lets a private target through (LAN profile)", async () => {
    process.env.ALLOW_PRIVATE_GROCY = "true";
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ grocy_version: { Version: "4.7.1" } }), { status: 200 }),
    );
    const res = await POST(makeRequest(JSON.stringify({ url: "http://127.0.0.1:9999" })));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});

describe("connection route — env-pinned target exemption (iteration #58)", () => {
  it("mode 'key' login against a private env-pinned hostname passes WITHOUT ALLOW_PRIVATE_GROCY", async () => {
    // Live incident: GROCY_BASE_URL=http://ap:8091 resolves into 192.168.x.x
    // on the LAN — the guard blocked the resubmitted pinned URL with 400
    // forbidden_target and login was impossible without the env escape hatch.
    process.env.GROCY_BASE_URL = "http://ap:8091";
    lookupMock.mockResolvedValue([{ address: "192.168.0.7", family: 4 }]);
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ grocy_version: { Version: "4.7.1" } }), { status: 200 }),
    );
    const res = await POST(makeRequest(JSON.stringify({ url: "http://ap:8091", apiKey: "k" })));
    expect(res.status).toBe(200);
    // key present -> two probe fetches: /api/system/info + /api/user/settings
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const cookie = res.headers.getSetCookie()[0] ?? "";
    expect(cookie).toContain("pantrify-conn=");
  });

  it("env-pinned private IP literal passes too (no DNS needed, cookie roundtrip)", async () => {
    process.env.GROCY_BASE_URL = "http://192.168.1.10:8080/"; // trailing slash — must still match
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ grocy_version: { Version: "4.7.1" } }), { status: 200 }),
    );
    const res = await POST(makeRequest(JSON.stringify({ url: "http://192.168.1.10:8080", apiKey: "k" })));
    expect(res.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2); // system/info + user/settings
  });

  it("a DIFFERENT private URL is still blocked even when GROCY_BASE_URL is set", async () => {
    process.env.GROCY_BASE_URL = "http://ap:8091";
    const res = await POST(makeRequest(JSON.stringify({ url: "http://192.168.1.1:8080" })));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_target" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("the exemption does not widen when GROCY_BASE_URL is unset (url+key first run)", async () => {
    lookupMock.mockResolvedValue([{ address: "10.0.0.7", family: 4 }]);
    const res = await POST(makeRequest(JSON.stringify({ url: "http://ap:8091" })));
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "forbidden_target" } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("connection route — login screen support (iteration #53)", () => {
  it("500 server_not_configured and NO cookie when SESSION_SECRET is missing (no silent login loop)", async () => {
    const saved = process.env.SESSION_SECRET;
    delete process.env.SESSION_SECRET;
    try {
      fetchMock.mockResolvedValue(
        new Response(JSON.stringify({ grocy_version: { Version: "4.7.1" } }), { status: 200 }),
      );
      const res = await POST(makeRequest(JSON.stringify({ url: "https://demo.grocy.info", apiKey: "k" })));
      expect(res.status).toBe(500);
      await expect(res.json()).resolves.toMatchObject({ error: { code: "server_not_configured" } });
      expect(res.headers.getSetCookie()).toHaveLength(0);
    } finally {
      process.env.SESSION_SECRET = saved;
    }
  });

  it("401 from Grocy /api/system/info maps to unauthorized (key rejected), not network", async () => {
    fetchMock.mockResolvedValue(new Response("unauthorized", { status: 401 }));
    const res = await POST(makeRequest(JSON.stringify({ url: "https://grocy.example.com", apiKey: "nope" })));
    expect(res.status).toBe(401);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "unauthorized" } });
    expect(fetchMock).toHaveBeenCalledOnce(); // probe stopped at system/info
  });
});

describe("connection route — demo kiosk profile (iteration #54)", () => {
  it("POST is refused with 403 demo_mode and NOTHING is probed or stored", async () => {
    process.env.DEMO_MODE = "true";
    const res = await POST(makeRequest(JSON.stringify({ url: "https://evil.example.net", apiKey: "k" })));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toMatchObject({ error: { code: "demo_mode" } });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.headers.getSetCookie()).toHaveLength(0);
  });

  it("DELETE reports the live demo status instead of a fake disconnect", async () => {
    process.env.DEMO_MODE = "true";
    const res = await DELETE(new NextRequest("http://localhost:3000/api/connection", { method: "DELETE" }));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      connected: true,
      baseUrl: "https://demo.grocy.info",
      source: "demo",
      hasKey: false,
    });
  });
});

describe("connection route — rate limiting (iteration #34, A07)", () => {
  it("429 + Retry-After + no-store after the per-minute budget is spent", async () => {
    process.env.RATE_LIMIT_CONNECTION_PER_MINUTE = "2";
    const headers = { "x-forwarded-for": "198.51.100.50" };
    const bodies = ["https://grocy1.example.com", "https://grocy2.example.com", "https://grocy3.example.com"].map(
      (url) => makeRequest(JSON.stringify({ url }), headers),
    );

    const first = await POST(bodies[0]!);
    const second = await POST(bodies[1]!);
    const third = await POST(bodies[2]!);

    expect(first.status).not.toBe(429);
    expect(second.status).not.toBe(429);
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toMatch(/^\d+$/);
    expect(third.headers.get("cache-control")).toBe("no-store");
    await expect(third.json()).resolves.toMatchObject({ error: { code: "rate_limited" } });
  });

  it("rate limiting applies before the origin gate (counts hostile noise)", async () => {
    process.env.RATE_LIMIT_CONNECTION_PER_MINUTE = "1";
    const headers = {
      "x-forwarded-for": "198.51.100.51",
      origin: "https://evil.example.net",
      "sec-fetch-site": "cross-site",
    };
    const first = await POST(makeRequest(JSON.stringify({ url: "https://a.example.com" }), headers));
    const second = await POST(makeRequest(JSON.stringify({ url: "https://b.example.com" }), headers));
    expect(first.status).toBe(403); // origin gate
    expect(second.status).toBe(429); // budget burnt by the hostile first request
  });

  it("DELETE is rate-limited on the same bucket", async () => {
    process.env.RATE_LIMIT_CONNECTION_PER_MINUTE = "1";
    const headers = { "x-forwarded-for": "198.51.100.52" };
    const first = await DELETE(
      new NextRequest("http://localhost:3000/api/connection", { method: "DELETE", headers }),
    );
    const second = await DELETE(
      new NextRequest("http://localhost:3000/api/connection", { method: "DELETE", headers }),
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(429);
  });
});
