// @vitest-environment jsdom
// happy-dom теряет заголовки конструктора Request (гочча категории DOMPurify
// из #31: jsdom — эталонное окружение); origin-гейт без заголовков не проверить.
import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { isTrustedOrigin } from "@/lib/http-origin-guard";

/** Origin gate (iteration #33, PAT: Cross-Site Request Forgery —
 * "JSON POST - Simple Request" vector: text/plain bypasses the preflight,
 * SameSite=Strict does not stop a fresh Set-Cookie on the forged request). */

function req(headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost:3000/api/connection", { method: "POST", headers });
}

describe("isTrustedOrigin", () => {
  it("allows requests without Origin/Sec-Fetch-Site (curl, tests, server-to-server)", () => {
    expect(isTrustedOrigin(req())).toBe(true);
  });

  it("allows same-origin Origin (host matches, scheme may differ behind a TLS proxy)", () => {
    expect(isTrustedOrigin(req({ origin: "http://localhost:3000" }))).toBe(true);
    expect(isTrustedOrigin(req({ origin: "https://localhost:3000" }))).toBe(true);
  });

  it("rejects a cross-site Origin (the CSRF vector)", () => {
    expect(isTrustedOrigin(req({ origin: "https://evil.example" }))).toBe(false);
    expect(isTrustedOrigin(req({ origin: "http://localhost:3001" }))).toBe(false);
  });

  it("rejects Origin: null (sandboxed iframe / opaque origin — fail secure)", () => {
    expect(isTrustedOrigin(req({ origin: "null" }))).toBe(false);
  });

  it("rejects a malformed Origin header", () => {
    expect(isTrustedOrigin(req({ origin: "not-a-url" }))).toBe(false);
  });

  it("respects Sec-Fetch-Site: same-origin / same-site / none, rejects cross-site", () => {
    expect(isTrustedOrigin(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(isTrustedOrigin(req({ "sec-fetch-site": "same-site" }))).toBe(true);
    // "none" = direct navigation / address bar, not a forged cross-site call
    expect(isTrustedOrigin(req({ "sec-fetch-site": "none" }))).toBe(true);
    expect(isTrustedOrigin(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
  });

  it("iteration #61: Sec-Fetch-Site same-origin settles it alone — behind a Host-rewriting proxy (platform preview edge) the honest same-origin request passes", () => {
    // The browser vouches the request is same-origin (forbidden header, JS
    // cannot forge it); Host arrives rewritten by the edge — that is a proxy
    // artifact, not CSRF. This is exactly the preview incident.
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: {
        origin: "https://demo-preview.example",
        host: "internal-sandbox-host:3000",
        "sec-fetch-site": "same-origin",
      },
    });
    expect(isTrustedOrigin(r)).toBe(true);
  });

  it("iteration #61: Fetch Metadata still wins — cross-site + matching Origin + matching Host is rejected", () => {
    expect(
      isTrustedOrigin(
        req({ origin: "http://localhost:3000", "sec-fetch-site": "cross-site", host: "localhost:3000" }),
      ),
    ).toBe(false);
  });

  it("iteration #61: same-site/none do NOT settle it alone — sibling-subdomain origin still needs the Host match", () => {
    // "same-site" is cross-origin sibling territory (another app on the same
    // eTLD+1 is a real CSRF page): keep them under the Host comparison.
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "localhost:3000", "sec-fetch-site": "same-site" },
    });
    expect(isTrustedOrigin(r)).toBe(false);
  });

  it("iteration #61: X-Forwarded-Host (first value) is accepted as the client-facing host — pre-2020 browsers behind a Host-rewriting proxy", () => {
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: {
        origin: "https://app.example",
        host: "10.0.0.5:3000",
        "x-forwarded-host": "app.example",
      },
    });
    expect(isTrustedOrigin(r)).toBe(true);
  });

  it("iteration #61: a forwarded-host CHAIN uses the first (client-facing) value", () => {
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: {
        origin: "https://app.example",
        host: "10.0.0.5:3000",
        "x-forwarded-host": "app.example, 10.0.0.5:3000",
      },
    });
    expect(isTrustedOrigin(r)).toBe(true);
  });

  it("iteration #61: X-Forwarded-Host does NOT rescue a genuinely cross-site Origin", () => {
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "10.0.0.5:3000",
        "x-forwarded-host": "app.example",
      },
    });
    expect(isTrustedOrigin(r)).toBe(false);
  });

  it("iteration #61: default ports are normalized — Origin without :443 matches Host with :443", () => {
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: { origin: "https://app.example", host: "app.example:443" },
    });
    expect(isTrustedOrigin(r)).toBe(true);
    // a REAL custom port is still an exact-match requirement
    const custom = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: { origin: "https://app.example", host: "app.example:8444" },
    });
    expect(isTrustedOrigin(custom)).toBe(false);
  });

  it("Fetch Metadata wins over a spoofed matching Origin: cross-site + matching origin is rejected", () => {
    // An attacker able to fake one header still fails when the other is honest.
    expect(isTrustedOrigin(req({ origin: "http://localhost:3000", "sec-fetch-site": "cross-site" }))).toBe(false);
  });

  it("rejects when Origin disagrees with the Host header (host-part comparison)", () => {
    const r = new NextRequest("http://localhost:3000/api/connection", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "localhost:3000" },
    });
    expect(isTrustedOrigin(r)).toBe(false);
  });

  it("behind a TLS proxy: Origin https + public Host passes (scheme mismatch is expected)", () => {
    const r = new NextRequest("https://pantrify.example/api/connection", {
      method: "POST",
      headers: { origin: "https://pantrify.example", host: "pantrify.example" },
    });
    expect(isTrustedOrigin(r)).toBe(true);
  });
});
