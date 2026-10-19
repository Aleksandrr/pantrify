import { describe, expect, it } from "vitest";
import { autoSlug, slugValid, slugify } from "@/lib/slug";

describe("slugify (cyrillic → latin technical names)", () => {
  it("transliterates cyrillic captions", () => {
    expect(slugify("Домашний инвентарь")).toBe("domashniy-inventar");
    expect(slugify("Батарейки")).toBe("batareyki");
    expect(slugify("Гарантия до")).toBe("garantiya-do");
  });

  it("keeps latin captions as-is (lowercased, dashes normalized)", () => {
    expect(slugify("Home Inventory")).toBe("home-inventory");
    expect(slugify("Books_and Notes")).toBe("books-and-notes");
  });

  it("drops punctuation and collapses repeated separators", () => {
    expect(slugify("  Уборка, кухни!  ")).toBe("uborka-kuhni");
    expect(slugify("a -- b")).toBe("a-b");
  });

  it("returns an empty slug for symbol-only captions", () => {
    expect(slugify("!!! ...")).toBe("");
    expect(slugify("")).toBe("");
  });

  it("validates the Grocy name format", () => {
    expect(slugValid("domashniy-inventar")).toBe(true);
    expect(slugValid("a")).toBe(true);
    expect(slugValid("-bad")).toBe(false);
    expect(slugValid("1bad")).toBe(false);
    expect(slugValid("плохое")).toBe(false);
    expect(slugValid("")).toBe(false);
  });
});

describe("autoSlug", () => {
  it("uses the transliterated caption when it yields a valid slug", () => {
    expect(autoSlug("Домашний инвентарь", "razdel")).toBe("domashniy-inventar");
    expect(autoSlug("Warranty", "pole")).toBe("warranty");
  });

  it("falls back to a prefixed unique-ish slug for symbol-only captions", () => {
    const fallback = autoSlug("!!!", "razdel");
    expect(fallback).toMatch(/^razdel-[a-z0-9]+$/);
    expect(slugValid(fallback)).toBe(true);
  });
});
