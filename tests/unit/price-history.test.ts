import { describe, expect, it } from "vitest";
import { priceHistoryEntrySchema } from "@/lib/grocy/schemas/stock";

/**
 * Price history schema (iteration #25): the OpenAPI spec claims `store_id`,
 * but the live endpoint embeds the FULL store object as `shopping_location`
 * (verified on demo 4.7.1 — gotchas №39). The schema must accept both the
 * object and null, and the store object must carry its name for the UI.
 */

describe("priceHistoryEntrySchema", () => {
  it("parses a priced purchase with an embedded store object", () => {
    const parsed = priceHistoryEntrySchema.parse({
      date: "2026-10-16",
      price: 0.64,
      shopping_location: {
        id: 1,
        name: "DemoSupermarket1",
        description: null,
        row_created_timestamp: "2026-10-17 00:50:08",
        active: 1,
      },
    });
    expect(parsed.shopping_location?.name).toBe("DemoSupermarket1");
    expect(parsed.price).toBe(0.64);
  });

  it("parses a purchase without a store (null) and without a price", () => {
    const parsed = priceHistoryEntrySchema.parse({
      date: "2026-10-21",
      price: null,
      shopping_location: null,
    });
    expect(parsed.shopping_location).toBeNull();
    expect(parsed.price).toBeNull();
  });

  it("rejects the spec's claimed store_id shape — the live object is required", () => {
    expect(() =>
      priceHistoryEntrySchema.parse({
        date: "2026-10-21",
        price: 1.5,
        store_id: 3,
      }),
    ).toThrow();
  });
});
