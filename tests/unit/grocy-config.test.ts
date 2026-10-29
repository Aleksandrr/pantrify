import { describe, expect, it } from "vitest";
import { grocyApiUrl, loginGateFrom, normalizeBaseUrl, openConnection, sealConnection } from "@/lib/grocy/config";

process.env.SESSION_SECRET = "a".repeat(64);

describe("normalizeBaseUrl (anti-SSRF boundary)", () => {
  it("accepts plain https urls and strips trailing slash", () => {
    expect(normalizeBaseUrl("https://grocy.example.com/")).toBe("https://grocy.example.com");
  });
  it("accepts http with port and subdirectory", () => {
    expect(normalizeBaseUrl("http://192.168.1.10:8080/grocy/")).toBe("http://192.168.1.10:8080/grocy");
  });
  it("rejects non-http schemes", () => {
    expect(normalizeBaseUrl("ftp://example.com")).toBeNull();
    expect(normalizeBaseUrl("file:///etc/passwd")).toBeNull();
    expect(normalizeBaseUrl("javascript:alert(1)")).toBeNull();
  });
  it("rejects userinfo", () => {
    expect(normalizeBaseUrl("https://user:pass@example.com")).toBeNull();
  });
  it("rejects fragments and garbage", () => {
    expect(normalizeBaseUrl("https://example.com/#x")).toBeNull();
    expect(normalizeBaseUrl("not a url")).toBeNull();
    expect(normalizeBaseUrl("")).toBeNull();
  });
  it("rejects oversized input", () => {
    expect(normalizeBaseUrl(`https://${"a".repeat(300)}.com`)).toBeNull();
  });
});

describe("connection cookie seal/open", () => {
  it("roundtrips url and key", () => {
    const sealed = sealConnection({ baseUrl: "https://grocy.example.com", apiKey: "secret-key" });
    expect(sealed).toBeTruthy();
    const opened = openConnection(sealed ?? "");
    expect(opened).toEqual({ baseUrl: "https://grocy.example.com", apiKey: "secret-key" });
  });
  it("roundtrips without a key", () => {
    const sealed = sealConnection({ baseUrl: "https://demo.grocy.info" });
    const opened = openConnection(sealed ?? "");
    expect(opened).toEqual({ baseUrl: "https://demo.grocy.info" });
  });
  it("tampered cookie fails closed", () => {
    const sealed = sealConnection({ baseUrl: "https://grocy.example.com", apiKey: "k" });
    const tampered = `${sealed?.slice(0, -4)}AAAA`;
    expect(openConnection(tampered)).toBeNull();
  });
  it("cookie from another secret fails closed", () => {
    const sealed = sealConnection({ baseUrl: "https://grocy.example.com" });
    process.env.SESSION_SECRET = "b".repeat(64);
    expect(openConnection(sealed ?? "")).toBeNull();
    process.env.SESSION_SECRET = "a".repeat(64);
  });
  it("garbage input fails closed", () => {
    expect(openConnection("v1.!!!")).toBeNull();
    expect(openConnection("v2.whatever")).toBeNull();
  });
});

describe("grocyApiUrl", () => {
  it("builds api path for root deployments", () => {
    expect(grocyApiUrl({ baseUrl: "https://demo.grocy.info" }, ["stock"], "")).toBe(
      "https://demo.grocy.info/api/stock",
    );
  });
  it("preserves subdirectories", () => {
    expect(grocyApiUrl({ baseUrl: "https://host/grocy" }, ["stock", "products", 5], "")).toBe(
      "https://host/grocy/api/stock/products/5",
    );
  });
  it("encodes path segments (barcodes)", () => {
    expect(grocyApiUrl({ baseUrl: "https://host" }, ["stock", "products", "by-barcode", "40/1 2"], "")).toBe(
      "https://host/api/stock/products/by-barcode/40%2F1%202",
    );
  });
  it("passes through query params but strips the gateway port marker", () => {
    expect(grocyApiUrl({ baseUrl: "https://host" }, ["stock"], "XTransformPort=3000&order=name")).toBe(
      "https://host/api/stock?order=name",
    );
  });
});

describe("loginGateFrom (iteration #53)", () => {
  it("no connection at all -> login asking for url + key", () => {
    expect(loginGateFrom(null)).toEqual({ kind: "login", mode: "url+key", envUrl: null });
  });
  it("env url without a key -> login with the key field only, env url pinned", () => {
    expect(loginGateFrom({ connection: { baseUrl: "https://grocy.example.com" }, source: "env" })).toEqual({
      kind: "login",
      mode: "key",
      envUrl: "https://grocy.example.com",
    });
  });
  it("env url with a key -> straight into the app (headless single user)", () => {
    expect(
      loginGateFrom({ connection: { baseUrl: "https://grocy.example.com", apiKey: "k" }, source: "env" }),
    ).toEqual({ kind: "app" });
  });
  it("cookie session with a key -> app", () => {
    expect(
      loginGateFrom({ connection: { baseUrl: "https://grocy.example.com", apiKey: "k" }, source: "cookie" }),
    ).toEqual({ kind: "app" });
  });
  it("cookie session without a key (demo) -> app — no login loop after a keyless connect", () => {
    expect(loginGateFrom({ connection: { baseUrl: "https://demo.grocy.info" }, source: "cookie" })).toEqual({
      kind: "app",
    });
  });
  it("cookie session beats the env url+key (user switched instance via UI)", () => {
    expect(
      loginGateFrom({ connection: { baseUrl: "https://other.example.net", apiKey: "u" }, source: "cookie" }),
    ).toEqual({ kind: "app" });
  });
});

describe("grocyApiUrl namespace guard (iteration #34, defense-in-depth)", () => {
  it("rejects dot-dot segments before any URL construction", () => {
    expect(() => grocyApiUrl({ baseUrl: "https://host" }, [".."], "")).toThrow();
    expect(() => grocyApiUrl({ baseUrl: "https://host" }, ["system", ".."], "")).toThrow();
    expect(() => grocyApiUrl({ baseUrl: "https://host/grocy" }, ["..", ".."], "")).toThrow();
  });
  it("rejects dot and empty segments", () => {
    expect(() => grocyApiUrl({ baseUrl: "https://host" }, ["."], "")).toThrow();
    expect(() => grocyApiUrl({ baseUrl: "https://host" }, ["stock", ""], "")).toThrow();
  });
  it("keeps accepting legitimate segments (slash inside a segment stays encoded)", () => {
    expect(grocyApiUrl({ baseUrl: "https://host" }, ["stock", "a/b"], "")).toBe(
      "https://host/api/stock/a%2Fb",
    );
  });
});

describe("parseSealed SSRF regression (iteration #34)", () => {
  it("rejects a sealed cookie pointing at a loopback literal", () => {
    const sealed = sealConnection({ baseUrl: "http://127.0.0.1:9999" });
    expect(sealed).toBeTruthy();
    expect(openConnection(sealed ?? "")).toBeNull();
  });
  it("rejects link-local (cloud metadata) and private ranges", () => {
    for (const baseUrl of ["http://169.254.169.254", "http://10.0.0.5", "http://192.168.1.10:8080", "http://[::1]:9999"]) {
      const sealed = sealConnection({ baseUrl });
      expect(openConnection(sealed ?? "")).toBeNull();
    }
  });
  it("ALLOW_PRIVATE_GROCY=true re-enables private targets (self-hosted LAN profile)", () => {
    process.env.ALLOW_PRIVATE_GROCY = "true";
    try {
      const sealed = sealConnection({ baseUrl: "http://127.0.0.1:9999" });
      expect(openConnection(sealed ?? "")).toEqual({ baseUrl: "http://127.0.0.1:9999" });
    } finally {
      delete process.env.ALLOW_PRIVATE_GROCY;
    }
  });
  it("public hosts keep working", () => {
    const sealed = sealConnection({ baseUrl: "https://demo.grocy.info" });
    expect(openConnection(sealed ?? "")).toEqual({ baseUrl: "https://demo.grocy.info" });
  });
});
