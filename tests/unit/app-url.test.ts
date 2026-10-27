import { describe, expect, it } from "vitest";
import { normalizePublicAppUrl } from "@/lib/app-url";

/** PUBLIC_APP_URL normalization (iteration #48): the QR deep-link origin —
 *  garbage never reaches the label generator, unset falls back to the
 *  legacy kladovaya:// scheme. */
describe("normalizePublicAppUrl", () => {
  it("passes through a clean https origin", () => {
    expect(normalizePublicAppUrl("https://pantrify.example.com")).toBe("https://pantrify.example.com");
  });

  it("keeps an explicit port", () => {
    expect(normalizePublicAppUrl("http://192.168.1.20:3000")).toBe("http://192.168.1.20:3000");
  });

  it("trims whitespace and trailing slashes", () => {
    expect(normalizePublicAppUrl("  https://pantrify.example.com/  ")).toBe("https://pantrify.example.com");
    expect(normalizePublicAppUrl("http://host:3000///")).toBe("http://host:3000");
  });

  it("returns null for unset, empty or blank values", () => {
    expect(normalizePublicAppUrl(undefined)).toBeNull();
    expect(normalizePublicAppUrl(null)).toBeNull();
    expect(normalizePublicAppUrl("")).toBeNull();
    expect(normalizePublicAppUrl("   ")).toBeNull();
  });

  it("returns null for non-http(s) or malformed values", () => {
    expect(normalizePublicAppUrl("ftp://example.com")).toBeNull();
    expect(normalizePublicAppUrl("example.com")).toBeNull();
    expect(normalizePublicAppUrl("kladovaya://asset")).toBeNull();
    expect(normalizePublicAppUrl("https://")).toBeNull();
    expect(normalizePublicAppUrl("not a url")).toBeNull();
  });
});
