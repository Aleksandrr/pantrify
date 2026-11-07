import { describe, expect, it } from "vitest";
import {
  normalizeImportValue,
  parseAssetImportSheet,
  importTitleField,
} from "@/modules/assets/asset-import";
import type { Userfield } from "@/lib/grocy/schemas/custom";

/**
 * Adversarial battery for the custom-asset import (iteration #67) — payloads
 * from PayloadsAllTheThings (CSV/formula injection, XSS/javascript-URI,
 * prototype-pollution keys, unicode and numeric edge cases, encoding
 * garbage). The import must reject or neutralize every one of them and never
 * crash; nothing hostile may reach the values object.
 */

function field(
  name: string,
  caption: string,
  type: Userfield["type"],
  config: string | null = null,
  showAsColumn = false,
): Userfield {
  return {
    id: 1,
    entity: "userentity-qa",
    name,
    caption,
    type,
    show_as_column_in_tables: showAsColumn,
    row_created_timestamp: "2026-11-03 00:00:00",
    config,
    sort_number: null,
    input_required: false,
    default_value: null,
  };
}

const title = field("nazvanie", "Название", "text-single-line", null, true);
const link = field("ssylka", "Ссылка", "link");
const linkTitle = field("ssylka2", "Ссылка с заголовком", "link-with-title");

describe("normalizeImportValue: PAT payloads", () => {
  it.each([
    "=cmd|'/c calc'!A0",
    "=2+5+cmd|' /C calc'!A0",
    "+1+1",
    "-2+5",
    "@SUM(1+1)*cmd|'/C calc'!A0",
    "=HYPERLINK(\"javascript:alert(1)\",\"click me\")",
    "<script>alert(1)</script>",
    "<img src=x onerror=alert(1)>",
    "{{7*7}}",
    "${7*7}",
    "<%= 7*7 %>",
    "{{constructor.constructor('alert(1)')()}}",
  ])("keeps %j as plain inert TEXT (no execution path)", (payload) => {
    const result = normalizeImportValue(field("note", "Примечание", "text-single-line"), payload);
    expect(result).toEqual({ ok: true, value: payload });
  });

  it.each([
    "javascript:alert(1)",
    "JAVASCRIPT:alert(document.cookie)",
    " \tjavascript:alert(1)",
    "jav\tascript:alert(1)",
    "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    "vbscript:msgbox",
    "file:///etc/passwd",
  ])("refuses the hostile link %j", (payload) => {
    expect(normalizeImportValue(link, payload)).toEqual({ ok: false, kind: "link" });
    expect(normalizeImportValue(linkTitle, payload)).toEqual({ ok: false, kind: "link" });
  });

  it("refuses a hostile link inside the link-with-title JSON form", () => {
    const json = JSON.stringify({ title: "click", link: "javascript:alert(1)" });
    expect(normalizeImportValue(linkTitle, json)).toEqual({ ok: false, kind: "link" });
  });

  it.each([
    "https://example.com",
    "http://example.com/a?b=1",
    "mailto:x@y.z",
    "tel:+7999",
    "example.com/path", // scheme-less — resolves against the origin, inert
  ])("allows the sane link %j", (payload) => {
    expect(normalizeImportValue(link, payload)).toEqual({ ok: true, value: payload });
  });

  it("strips C0 control noise and NUL bytes from every cell", () => {
    expect(normalizeImportValue(title, "Но\u0000ж")).toEqual({ ok: true, value: "Нож" });
    expect(normalizeImportValue(title, "\u0001\u0002Но\u007Fж")).toEqual({ ok: true, value: "Нож" });
    // Legit breaks survive in multi-line text.
    expect(normalizeImportValue(field("m", "Многострочное", "text-multi-line"), "а\tб\nв\r\nг")).toEqual({
      ok: true,
      value: "а\tб\nв\r\nг",
    });
  });

  it("replaces lone surrogates (hostile CESU-8) with U+FFFD, keeps pairs", () => {
    const lone = "но\uD800ж";
    const result = normalizeImportValue(title, lone);
    expect(result.ok && result.value).toBe("но\uFFFDж");
    const pair = "нож😀";
    const kept = normalizeImportValue(title, pair);
    expect(kept.ok && kept.value).toBe("нож😀");
  });
});

describe("normalizeImportValue: numeric/date/option edges", () => {
  const number = field("num", "Число", "number-decimal");
  const integral = field("int", "Целое", "number-integral");
  const date = field("date", "Дата", "date");
  const checkbox = field("chk", "Чекбокс", "checkbox");
  const list = field("list", "Список", "preset-list", "Гараж\nКухня");

  it.each([
    "１２３", // full-width digits
    "1e999", // Infinity
    "NaN",
    "Infinity",
    "-Infinity",
    "0x1F",
    "1.2.3",
    "--5",
    "5..2",
    "١٢٣", // Arabic-Indic digits
  ])("rejects the non-number %j", (payload) => {
    expect(normalizeImportValue(number, payload)).toEqual({ ok: false, kind: "number" });
  });

  it("accepts honest exponent/comma/NBSP numbers and rejects floats for integral", () => {
    expect(normalizeImportValue(number, "1\u00A0250,50")).toEqual({ ok: true, value: "1250.5" });
    expect(normalizeImportValue(number, "1e3")).toEqual({ ok: true, value: "1000" });
    expect(normalizeImportValue(number, "5.")).toEqual({ ok: true, value: "5" });
    expect(normalizeImportValue(number, ".5")).toEqual({ ok: true, value: "0.5" });
    expect(normalizeImportValue(number, "-.5e-2")).toEqual({ ok: true, value: "-0.005" });
    expect(normalizeImportValue(integral, "5")).toEqual({ ok: true, value: "5" });
    expect(normalizeImportValue(integral, "5.5")).toEqual({ ok: false, kind: "int" });
    expect(normalizeImportValue(integral, "1e3")).toEqual({ ok: true, value: "1000" });
  });

  it("parses a hostile max-length numeric cell in linear time (ReDoS regression, #68)", () => {
    // Pre-fix shape `\d+\.?\d*` re-splits one digit run between two quantifiers:
    // 535 ms per 32 767-char cell (measured, scripts/redox-bench.mjs) — a 10 MB
    // sheet of such cells pins the tab for minutes. The linear shape must stay
    // far under a generous CI bound while still REJECTING the hostile value.
    const hostile = "7".repeat(32_767) + "e5x";
    const t0 = performance.now();
    const result = normalizeImportValue(number, hostile);
    const elapsed = performance.now() - t0;
    expect(result).toEqual({ ok: false, kind: "number" });
    expect(elapsed).toBeLessThan(250); // old shape needed ~535 ms for ONE cell
  });

  it.each([
    "31.02.2026",
    "2026-13-01",
    "0000-01-01",
    "2026-02-30",
    "00.00.0000",
    "2026/13/01",
    "99999999",
  ])("rejects the impossible date %j", (payload) => {
    expect(normalizeImportValue(date, payload)).toEqual({ ok: false, kind: "date" });
  });

  it.each(["ДА", "Yes", "TRUE", "д", "+"])(`accepts checkbox %j`, (payload) => {
    expect(normalizeImportValue(checkbox, payload)).toEqual({ ok: true, value: "1" });
  });
  it.each(["maybe", "ну", "2", "on"])(`rejects checkbox %j`, (payload) => {
    expect(normalizeImportValue(checkbox, payload)).toEqual({ ok: false, kind: "checkbox" });
  });

  it("matches options case-insensitively and rejects the unknown", () => {
    expect(normalizeImportValue(list, "ГАРАЖ")).toEqual({ ok: true, value: "Гараж" });
    expect(normalizeImportValue(list, "гараж ")).toEqual({ ok: true, value: "Гараж" });
    expect(normalizeImportValue(list, "Подвал")).toEqual({ ok: false, kind: "option" });
  });
});

describe("parseAssetImportSheet: hostile sheets", () => {
  const fields = [
    title,
    field("num", "Число", "number-decimal"),
    link,
    field("chk", "Чекбокс", "checkbox"),
  ];

  it("neutralizes prototype-pollution header keys — they are just unmapped", () => {
    const plan = parseAssetImportSheet(
      { rows: [["__proto__", "constructor", "__defineGetter__", "Запись"], ["{}", "[]", "x", "Нож"]] },
      fields,
      new Set(),
      ["Запись"],
    );
    expect(plan.unmapped).toEqual(["__proto__", "constructor", "__defineGetter__"]);
    const row = plan.rows[0];
    expect(row?.status).toBe("new");
    expect(row?.values).toEqual({ nazvanie: "Нож" });
    // No pollution of the values object (own keys only, plain prototype).
    expect(Object.getPrototypeOf(row?.values ?? {})).toBe(Object.prototype);
    expect(Object.hasOwn(row?.values ?? {}, "__proto__")).toBe(false);
    expect(Object.hasOwn(row?.values ?? {}, "constructor")).toBe(false);
  });

  it("formula payloads in the title stay inert text; dedup key is exact", () => {
    const plan = parseAssetImportSheet(
      { rows: [["Запись"], ["=cmd|'/c calc'!A0"], ["=2+5"]] },
      fields,
      new Set(),
      ["Запись"],
    );
    expect(plan.rows.map((row) => row.status)).toEqual(["new", "new"]);
    expect(plan.rows[0]?.title).toBe("=cmd|'/c calc'!A0");
  });

  it("hostile links mark the row as an error instead of importing", () => {
    const plan = parseAssetImportSheet(
      { rows: [["Запись", "Ссылка"], ["Нож", "javascript:alert(1)"]] },
      fields,
      new Set(),
      ["Запись"],
    );
    expect(plan.rows[0]?.status).toBe("error");
    expect(plan.rows[0]?.issues[0]).toEqual({ kind: "link", field: "Ссылка", value: "javascript:alert(1)" });
  });

  it("control characters are stripped from titles before dedup", () => {
    const plan = parseAssetImportSheet(
      { rows: [["Запись"], ["Но\u0000ж"], ["Нож"]] },
      fields,
      new Set(),
      ["Запись"],
    );
    // «Но\u0000ж» cleans to «Нож» → in-file duplicate of the second row.
    expect(plan.rows[0]?.title).toBe("Нож");
    expect(plan.rows[1]?.status).toBe("duplicate");
  });

  it("a 50k-char title cell parses without hanging (reader caps long cells)", () => {
    const longTitle = "a".repeat(50_000);
    const plan = parseAssetImportSheet({ rows: [["Запись"], [longTitle]] }, fields, new Set(), ["Запись"]);
    expect(plan.rows[0]?.title.length).toBe(50_000);
    expect(plan.rows[0]?.status).toBe("new");
  });

  it("title field is the first show-as-column field (checkbox yields none)", () => {
    expect(importTitleField(fields)).toBe(title);
    const checkboxFirst = [field("chk", "Чекбокс", "checkbox", null, true), title];
    expect(importTitleField(checkboxFirst)).toBeNull();
  });

  it("empty cells never block a row; only the title dedups", () => {
    const plan = parseAssetImportSheet(
      { rows: [["Запись", "Число", "Ссылка"], ["Нож", "", ""], ["Нож", "5", ""]] },
      fields,
      new Set(["нож"]),
      ["Запись"],
    );
    expect(plan.rows.map((row) => row.status)).toEqual(["duplicate", "duplicate"]);
  });
});
