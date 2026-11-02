import { describe, expect, it } from "vitest";
import { formatUserfieldValue } from "@/modules/master-data/userfield-controls";
import { USERFIELD_TYPES, type Userfield } from "@/lib/grocy/schemas/custom";

/** Iteration #64: money (number-currency) values render with the currency
 *  sign when the caller supplies the system_config currency; data paths
 *  (export/search/title) that pass no options keep the raw stored string. */

function makeField(overrides: Partial<Userfield> = {}): Userfield {
  return {
    id: 6,
    entity: "userentity-home-inventory",
    name: "stoimost",
    caption: "Стоимость",
    type: "number-currency",
    show_as_column_in_tables: true,
    row_created_timestamp: "2026-11-02 14:23:00",
    config: null,
    sort_number: null,
    input_required: false,
    default_value: null,
    ...overrides,
  };
}

const money = makeField();

describe("formatUserfieldValue — money fields (iteration #64)", () => {
  it("renders with the currency sign when a currency is given (ru/RUB)", () => {
    // Intl narrow no-break spaces are part of the output — pinned exactly.
    expect(formatUserfieldValue(money, "1250", { currency: "RUB", locale: "ru" })).toBe(
      "1\u00A0250,00\u00A0₽",
    );
  });

  it("honors the en locale and fractional values (en/USD)", () => {
    expect(formatUserfieldValue(money, "1250.5", { currency: "USD", locale: "en" })).toBe("$1,250.50");
  });

  it("defaults to the ru locale when only a currency is given", () => {
    expect(formatUserfieldValue(money, "12.5", { currency: "RUB" })).toBe("12,50\u00A0₽");
  });

  it("parses comma-decimal stored strings", () => {
    expect(formatUserfieldValue(money, "12,5", { currency: "RUB", locale: "ru" })).toBe("12,50\u00A0₽");
  });

  it("keeps the raw string on data paths without a currency (export/search/title)", () => {
    expect(formatUserfieldValue(money, "1250")).toBe("1250");
  });

  it("falls back to the raw string for non-numeric money values", () => {
    expect(formatUserfieldValue(money, "дорого", { currency: "RUB" })).toBe("дорого");
    expect(formatUserfieldValue(money, "", { currency: "RUB" })).toBe("");
  });

  it("leaves every other field type untouched", () => {
    const text = makeField({ type: "text-single-line", name: "nazvanie" });
    expect(formatUserfieldValue(text, "Нож шефский", { currency: "RUB" })).toBe("Нож шефский");
    const number = makeField({ type: "number-decimal", name: "kolichestvo" });
    expect(formatUserfieldValue(number, "3.5", { currency: "RUB" })).toBe("3.5");
  });

  it("covers every userfield type without options (regression: no crash, no currency)", () => {
    for (const type of USERFIELD_TYPES) {
      const field = makeField({ type, name: `f-${type}` });
      // A representative raw string every branch must return as-is or map.
      const out = formatUserfieldValue(field, "42");
      expect(typeof out).toBe("string");
      expect(out.includes("₽")).toBe(false);
    }
  });
});
