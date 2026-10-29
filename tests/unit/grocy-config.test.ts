import { describe, expect, it } from "vitest";
import { DEMO_GROCY_URL, isDemoModeEnv } from "@/lib/grocy/demo";
import {
  grocyApiUrl,
  isEnvPinnedTarget,
  loginGateFrom,
  normalizeBaseUrl,
  openConnection,
  sealConnection,
} from "@/lib/grocy/config";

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
  it("demo source -> straight into the app — no login screen in the kiosk profile (iteration #54)", () => {
    expect(loginGateFrom({ connection: { baseUrl: DEMO_GROCY_URL }, source: "demo" })).toEqual({ kind: "app" });
  });
});

describe("isDemoModeEnv (iteration #54)", () => {
  it("accepts the usual truthy spellings case-insensitively", () => {
    for (const value of ["true", "TRUE", "1", "on", "Yes", " true "]) {
      expect(isDemoModeEnv(value), value).toBe(true);
    }
  });
  it("rejects falsy, empty and garbage values", () => {
    for (const value of [undefined, "", "false", "0", "off", "no", "maybe", " true\u0000"]) {
      expect(isDemoModeEnv(value), String(value)).toBe(false);
    }
  });
});

describe("resolveConnection — demo kiosk priority (iteration #54)", () => {
  it("DEMO_MODE=true resolves to the pinned demo connection without touching cookies", async () => {
    const { resolveConnection } = await import("@/lib/grocy/config");
    process.env.DEMO_MODE = "true";
    try {
      await expect(resolveConnection()).resolves.toEqual({
        connection: { baseUrl: DEMO_GROCY_URL },
        source: "demo",
      });
    } finally {
      delete process.env.DEMO_MODE;
    }
  });
  it("DEMO_MODE=false keeps the normal resolution order (env fallback here)", async () => {
    const { resolveConnection } = await import("@/lib/grocy/config");
    const savedUrl = process.env.GROCY_BASE_URL;
    const savedKey = process.env.GROCY_API_KEY;
    process.env.DEMO_MODE = "false";
    process.env.GROCY_BASE_URL = "https://grocy.example.com";
    process.env.GROCY_API_KEY = "k";
    try {
      // No request context in the unit runner: without DEMO_MODE the resolver
      // would reach for cookies() and throw — reaching the env fallback at all
      // proves the demo branch did not short-circuit.
      await expect(resolveConnection()).rejects.toThrow();
    } finally {
      delete process.env.DEMO_MODE;
      if (savedUrl === undefined) delete process.env.GROCY_BASE_URL;
      else process.env.GROCY_BASE_URL = savedUrl;
      if (savedKey === undefined) delete process.env.GROCY_API_KEY;
      else process.env.GROCY_API_KEY = savedKey;
    }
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

describe("isEnvPinnedTarget (iteration #58)", () => {
  const savedUrl = process.env.GROCY_BASE_URL;

  it("exact match after normalization (trailing slash in env)", () => {
    process.env.GROCY_BASE_URL = "http://ap:8091/";
    try {
      expect(isEnvPinnedTarget("http://ap:8091")).toBe(true);
      expect(isEnvPinnedTarget("http://ap:8092")).toBe(false);
      expect(isEnvPinnedTarget("http://other.host:8091")).toBe(false);
    } finally {
      if (savedUrl === undefined) delete process.env.GROCY_BASE_URL;
      else process.env.GROCY_BASE_URL = savedUrl;
    }
  });

  it("no match when env is unset or garbage", () => {
    delete process.env.GROCY_BASE_URL;
    expect(isEnvPinnedTarget("https://demo.grocy.info")).toBe(false);
    process.env.GROCY_BASE_URL = "not a url";
    try {
      expect(isEnvPinnedTarget("https://demo.grocy.info")).toBe(false);
    } finally {
      if (savedUrl === undefined) delete process.env.GROCY_BASE_URL;
      else process.env.GROCY_BASE_URL = savedUrl;
    }
  });
});

describe("parseSealed env-pinned exemption (iteration #58)", () => {
  const savedUrl = process.env.GROCY_BASE_URL;

  it("a sealed private IP literal matching GROCY_BASE_URL opens (no login loop)", () => {
    process.env.GROCY_BASE_URL = "http://192.168.1.10:8080";
    try {
      const sealed = sealConnection({ baseUrl: "http://192.168.1.10:8080", apiKey: "k" });
      expect(openConnection(sealed ?? "")).toEqual({ baseUrl: "http://192.168.1.10:8080", apiKey: "k" });
    } finally {
      if (savedUrl === undefined) delete process.env.GROCY_BASE_URL;
      else process.env.GROCY_BASE_URL = savedUrl;
    }
  });

  it("a sealed private literal NOT matching env stays rejected (fail secure)", () => {
    process.env.GROCY_BASE_URL = "http://10.0.0.5:9090";
    try {
      const sealed = sealConnection({ baseUrl: "http://192.168.1.10:8080" });
      expect(openConnection(sealed ?? "")).toBeNull();
    } finally {
      if (savedUrl === undefined) delete process.env.GROCY_BASE_URL;
      else process.env.GROCY_BASE_URL = savedUrl;
    }
  });
});
