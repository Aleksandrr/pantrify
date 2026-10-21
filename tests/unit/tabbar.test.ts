import { describe, expect, it } from "vitest";
import { DEFAULT_TABBAR, parseTabSlot, parseTabbar, serializeTabbar } from "@/components/app-shell/tabbar";

describe("parseTabbar (localStorage is an external input — always sanitized)", () => {
  it("returns the default four core tabs for null / missing / garbage", () => {
    expect(parseTabbar(null)).toEqual(DEFAULT_TABBAR);
    expect(parseTabbar("")).toEqual(DEFAULT_TABBAR);
    expect(parseTabbar("{")).toEqual(DEFAULT_TABBAR);
    expect(parseTabbar("42")).toEqual(DEFAULT_TABBAR);
    expect(parseTabbar('"stock"')).toEqual(DEFAULT_TABBAR);
  });

  it("accepts a valid config and keeps its order", () => {
    expect(parseTabbar('["calendar","stock","shopping","household"]')).toEqual([
      "calendar",
      "stock",
      "shopping",
      "household",
    ]);
  });

  it("drops unknown slugs and pads the missing slots from the defaults", () => {
    expect(parseTabbar('["scanner","hacker-view"]')).toEqual(["scanner", "stock", "shopping", "recipes"]);
  });

  it("deduplicates and truncates to four slots", () => {
    expect(parseTabbar('["stock","stock","stock","stock"]')).toEqual([
      "stock",
      "shopping",
      "recipes",
      "household",
    ]);
    expect(parseTabbar('["dashboard","scanner","calendar","stock","recipes"]')).toEqual([
      "dashboard",
      "scanner",
      "calendar",
      "stock",
    ]);
  });

  it("ignores non-string entries", () => {
    expect(parseTabbar('[1,null,{},true,"shopping"]')).toEqual(["shopping", "stock", "recipes", "household"]);
  });

  it("round-trips through serializeTabbar", () => {
    const views = ["dashboard", "scanner", "calendar", "master"] as const;
    expect(parseTabbar(serializeTabbar(views))).toEqual(views);
  });
});

describe("custom asset sections as slot values (iteration #20)", () => {
  it("parseTabSlot accepts a pool view or entity:<slug>", () => {
    expect(parseTabSlot("stock")).toBe("stock");
    expect(parseTabSlot("entity:inventory")).toBe("entity:inventory");
    expect(parseTabSlot("entity:home-library")).toBe("entity:home-library");
  });

  it("parseTabSlot rejects malformed entity slugs and non-strings", () => {
    expect(parseTabSlot("entity:")).toBeNull();
    expect(parseTabSlot("entity:Инвентарь")).toBeNull();
    expect(parseTabSlot("entity:has space")).toBeNull();
    expect(parseTabSlot("entity:UPPER")).toBeNull();
    expect(parseTabSlot("hacker-view")).toBeNull();
    expect(parseTabSlot(null)).toBeNull();
    expect(parseTabSlot(42)).toBeNull();
  });

  it("keeps entity slots through parse/dedupe/pad and round-trips them", () => {
    expect(parseTabbar('["entity:inventory","stock","entity:inventory"]')).toEqual([
      "entity:inventory",
      "stock",
      "shopping",
      "recipes",
    ]);
    const slots = ["stock", "shopping", "recipes", "entity:inventory"] as const;
    expect(parseTabbar(serializeTabbar(slots))).toEqual(slots);
  });

  it("an entity slot counts toward the four-slot budget (no padding over it)", () => {
    expect(parseTabbar('["entity:inventory","stock","shopping","household","recipes"]')).toEqual([
      "entity:inventory",
      "stock",
      "shopping",
      "household",
    ]);
  });
});
