import { describe, expect, it } from "vitest";
import {
  buildQrPayload,
  buildQrUrl,
  navigateQrTarget,
  parseQrPayload,
  type QrViewTarget,
} from "@/lib/qr-deeplink";

/** Deep-link QR payloads for every listable section (iteration #50):
 *  URL form (PUBLIC_APP_URL) + legacy kladovaya:// fallback, strict parsing —
 *  everything else keeps flowing through the normal barcode path. */

const URL_CASES: { target: QrViewTarget; url: string }[] = [
  { target: { kind: "product", id: 42 }, url: "https://pantrify.example.com/?view=product&id=42" },
  { target: { kind: "recipe", id: 7 }, url: "http://192.168.1.20:3000/?view=recipe&id=7" },
  { target: { kind: "chore", id: 3 }, url: "https://pantrify.example.com/?view=household&tab=chores&id=3" },
  { target: { kind: "task", id: 11 }, url: "https://pantrify.example.com/?view=household&tab=tasks&id=11" },
  { target: { kind: "battery", id: 5 }, url: "https://pantrify.example.com/?view=household&tab=batteries&id=5" },
  { target: { kind: "equipment", id: 9 }, url: "https://pantrify.example.com/?view=household&tab=equipment&id=9" },
];

const LEGACY_CASES: { target: QrViewTarget; payload: string }[] = [
  { target: { kind: "product", id: 42 }, payload: "kladovaya://product/42" },
  { target: { kind: "recipe", id: 7 }, payload: "kladovaya://recipe/7" },
  { target: { kind: "chore", id: 3 }, payload: "kladovaya://chore/3" },
  { target: { kind: "task", id: 11 }, payload: "kladovaya://task/11" },
  { target: { kind: "battery", id: 5 }, payload: "kladovaya://battery/5" },
  { target: { kind: "equipment", id: 9 }, payload: "kladovaya://equipment/9" },
];

describe("buildQrUrl — URL form for every section", () => {
  it("maps each kind onto the view-router's query", () => {
    for (const { target, url } of URL_CASES) {
      const base = url.slice(0, url.indexOf("/?") + 1);
      expect(buildQrUrl(base, target)).toBe(url);
    }
  });

  it("round-trips through the parser", () => {
    for (const { target, url } of URL_CASES) {
      expect(parseQrPayload(url)).toEqual(target);
    }
  });
});

describe("buildQrPayload — legacy fallback without PUBLIC_APP_URL", () => {
  it("uses the per-kind kladovaya:// path", () => {
    for (const { target, payload } of LEGACY_CASES) {
      expect(buildQrPayload(target, null)).toBe(payload);
      expect(parseQrPayload(payload)).toEqual(target);
    }
  });

  it("prefers the absolute URL whenever an appUrl is configured", () => {
    expect(buildQrPayload({ kind: "product", id: 42 }, "https://pantrify.example.com")).toBe(
      "https://pantrify.example.com/?view=product&id=42",
    );
    // Trailing slash is trimmed off the origin.
    expect(buildQrPayload({ kind: "chore", id: 3 }, "http://192.168.1.20:3000/")).toBe(
      "http://192.168.1.20:3000/?view=household&tab=chores&id=3",
    );
  });
});

describe("parseQrPayload — strictness", () => {
  it("rejects foreign schemes, urls and plain barcodes", () => {
    expect(parseQrPayload("https://demo.grocy.info/stock")).toBeNull();
    expect(parseQrPayload("grocy://product/12")).toBeNull();
    expect(parseQrPayload("4006381333931")).toBeNull();
    expect(parseQrPayload("")).toBeNull();
  });

  it("rejects malformed ids in every form (fail closed)", () => {
    expect(parseQrPayload("kladovaya://product/0")).toBeNull();
    expect(parseQrPayload("kladovaya://product/-3")).toBeNull();
    expect(parseQrPayload("kladovaya://product/1.5")).toBeNull();
    expect(parseQrPayload("kladovaya://product/12abc")).toBeNull();
    expect(parseQrPayload("kladovaya://product/")).toBeNull();
    expect(parseQrPayload("kladovaya://chore")).toBeNull();
    // URL form: strict digits-only too (parseInt would read 1.5 as 1).
    expect(parseQrPayload("https://x.example/?view=product&id=1.5")).toBeNull();
    expect(parseQrPayload("https://x.example/?view=recipe&id=abc")).toBeNull();
    expect(parseQrPayload("https://x.example/?view=household&tab=chores&id=0")).toBeNull();
  });

  it("rejects URLs without a known view or without the id", () => {
    expect(parseQrPayload("https://x.example/?view=stock&id=1")).toBeNull();
    expect(parseQrPayload("https://x.example/?view=product")).toBeNull();
    expect(parseQrPayload("https://x.example/?view=household&tab=chores&id=3")).not.toBeNull();
    expect(parseQrPayload("https://x.example/?view=household&tab=mealPlan&id=3")).toBeNull();
    expect(parseQrPayload("https://x.example/?view=household&id=3")).toBeNull();
  });

  it("rejects a malformed URL without throwing", () => {
    expect(parseQrPayload("https://")).toBeNull();
    expect(parseQrPayload("http://")).toBeNull();
  });
});

describe("navigateQrTarget — scanner routing", () => {
  it("maps every kind onto the navigate() tuple", () => {
    expect(navigateQrTarget({ kind: "assets", id: 5, entityName: "tools" })).toEqual({
      view: "assets",
      id: 5,
      entity: "tools",
    });
    expect(navigateQrTarget({ kind: "product", id: 42 })).toEqual({ view: "product", id: 42 });
    expect(navigateQrTarget({ kind: "recipe", id: 7 })).toEqual({ view: "recipe", id: 7 });
    expect(navigateQrTarget({ kind: "chore", id: 3 })).toEqual({ view: "household", id: 3, tab: "chores" });
    expect(navigateQrTarget({ kind: "task", id: 11 })).toEqual({ view: "household", id: 11, tab: "tasks" });
    expect(navigateQrTarget({ kind: "battery", id: 5 })).toEqual({ view: "household", id: 5, tab: "batteries" });
    expect(navigateQrTarget({ kind: "equipment", id: 9 })).toEqual({
      view: "household",
      id: 9,
      tab: "equipment",
    });
  });
});
