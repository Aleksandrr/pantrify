import { describe, expect, it } from "vitest";
import { grocyApiUrl, normalizeBaseUrl, openConnection, sealConnection } from "@/lib/grocy/config";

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
