import { describe, expect, it } from "vitest";
import {
  importTitleField,
  mapImportColumns,
  normalizeImportValue,
  parseAssetImportSheet,
} from "@/modules/assets/asset-import";
import type { Userfield } from "@/lib/grocy/schemas/custom";

/** Import of custom asset records (iteration #66): column mapping against
 *  userfield captions, per-type validation/normalization and dedup — the
 *  pure half, i18n-free. */

function field(
  overrides: Partial<Userfield> & Pick<Userfield, "id" | "name" | "caption" | "type">,
): Userfield {
  return {
    entity: "userentity-qa",
    show_as_column_in_tables: false,
    row_created_timestamp: "2026-01-01 00:00:00",
    config: null,
    sort_number: null,
    input_required: false,
    default_value: null,
    ...overrides,
  };
}

function columnField(id: number, name: string, caption: string, type: Userfield["type"]): Userfield {
  return field({ id, name, caption, type, show_as_column_in_tables: true });
}

const NAME = columnField(1, "nazvanie", "Название", "text-single-line");
const QTY = field({ id: 2, name: "kolichestvo", caption: "Количество", type: "number-integral" });
const COST = field({ id: 3, name: "stoimost", caption: "Стоимость", type: "number-currency" });
const DATE = field({ id: 4, name: "data", caption: "Дата", type: "date" });
const CHECKBOX = field({ id: 5, name: "rashodnik", caption: "Расходник", type: "checkbox" });
const LIST = field({ id: 6, name: "mesto", caption: "Место", type: "preset-list", config: "Кухня\nГараж" });
const CHECKLIST = field({
  id: 7,
  name: "tagi",
  caption: "Теги",
  type: "preset-checklist",
  config: "хрупкое\nтяжёлое",
});
const PHOTO = field({ id: 8, name: "foto", caption: "Фото", type: "image" });
const NOTE = columnField(9, "primechanie", "Комментарий", "text-multi-line");

describe("importTitleField", () => {
  it("picks the first show-as-column field", () => {
    const fields = [QTY, NAME, NOTE];
    expect(importTitleField(fields)?.name).toBe("nazvanie");
  });

  it("a checkbox first column yields no title (recordTitle fallback semantics)", () => {
    const checkboxColumn = field({ id: 10, name: "flag", caption: "Флаг", type: "checkbox", show_as_column_in_tables: true });
    expect(importTitleField([checkboxColumn, NAME])).toBeNull();
  });

  it("no column fields — no title", () => {
    expect(importTitleField([QTY, COST])).toBeNull();
  });
});

describe("mapImportColumns", () => {
  it("matches captions case-insensitively and reports unknown headers", () => {
    const mapping = mapImportColumns(["название", "стоимость", "Прочее"], [NAME, COST], ["Запись"]);
    expect([...mapping.fields.entries()]).toEqual([
      [0, NAME],
      [1, COST],
    ]);
    expect(mapping.unmapped).toEqual(["Прочее"]);
    expect(mapping.fileSkipped).toEqual([]);
  });

  it("the export title header maps to the title field", () => {
    const mapping = mapImportColumns(["Запись", "Стоимость"], [NAME, COST, NOTE], ["Запись"]);
    expect(mapping.fields.get(0)).toBe(NAME);
    expect(mapping.fields.get(1)).toBe(COST);
    expect(mapping.unmapped).toEqual([]);
  });

  it("any of the passed title headers maps — cross-locale round-trip", () => {
    // An ru export (header «Запись») re-imported under an en UI ("Record").
    const mapping = mapImportColumns(["Record", "Стоимость"], [NAME, COST], ["Record", "Запись"]);
    expect(mapping.fields.get(0)).toBe(NAME);
    expect(mapping.unmapped).toEqual([]);
  });

  it("a field literally captioned «Запись» wins over the title header", () => {
    const zapisi = columnField(11, "zapis", "Запись", "text-single-line");
    const mapping = mapImportColumns(["Запись"], [zapisi, NAME], ["Запись"]);
    expect(mapping.fields.get(0)).toBe(zapisi);
  });

  it("file/image columns are reported as skipped, never mapped", () => {
    const mapping = mapImportColumns(["Название", "Фото"], [NAME, PHOTO], ["Запись"]);
    expect(mapping.fields.size).toBe(1);
    expect(mapping.fields.get(0)).toBe(NAME);
    expect(mapping.fileSkipped).toEqual(["Фото"]);
  });

  it("duplicate caption columns map the first occurrence only", () => {
    const mapping = mapImportColumns(["Стоимость", "стоимость"], [COST], ["Запись"]);
    expect([...mapping.fields.keys()]).toEqual([0]);
  });

  it("nothing matches — the first column falls back to the title field", () => {
    const mapping = mapImportColumns(["Name", "Qty"], [NAME, QTY], ["Запись"]);
    expect(mapping.fields.get(0)).toBe(NAME);
    expect(mapping.unmapped).toEqual(["Name", "Qty"]);
  });
});

describe("normalizeImportValue", () => {
  it("text passes through trimmed", () => {
    expect(normalizeImportValue(NAME, "  Нож шефский  ")).toEqual({ ok: true, value: "Нож шефский" });
    expect(normalizeImportValue(NOTE, "многострочный\nтекст")).toEqual({ ok: true, value: "многострочный\nтекст" });
  });

  it("integral numbers: digits, sign, exponent; rejects decimals and prose", () => {
    expect(normalizeImportValue(QTY, "5")).toEqual({ ok: true, value: "5" });
    expect(normalizeImportValue(QTY, " -7 ")).toEqual({ ok: true, value: "-7" });
    expect(normalizeImportValue(QTY, "1e3")).toEqual({ ok: true, value: "1000" });
    expect(normalizeImportValue(QTY, "12,5")).toEqual({ ok: false, kind: "int" });
    expect(normalizeImportValue(QTY, "много")).toEqual({ ok: false, kind: "number" });
    // Empty cells never block a row — the field just stays unfilled.
    expect(normalizeImportValue(QTY, "")).toEqual({ ok: true, value: "" });
    expect(normalizeImportValue(QTY, "  ")).toEqual({ ok: true, value: "" });
  });

  it("decimal/money numbers accept comma decimals and thousand spaces", () => {
    expect(normalizeImportValue(COST, "3500,50")).toEqual({ ok: true, value: "3500.5" });
    expect(normalizeImportValue(COST, "1\u00A0250")).toEqual({ ok: true, value: "1250" });
    expect(normalizeImportValue(COST, "1 250")).toEqual({ ok: true, value: "1250" });
    expect(normalizeImportValue(COST, "3.5e2")).toEqual({ ok: true, value: "350" });
    expect(normalizeImportValue(COST, "дорого")).toEqual({ ok: false, kind: "number" });
  });

  it("dates accept ISO and day-first local forms, reject calendar-invalid", () => {
    expect(normalizeImportValue(DATE, "2026-11-02")).toEqual({ ok: true, value: "2026-11-02" });
    expect(normalizeImportValue(DATE, "02.11.2026")).toEqual({ ok: true, value: "2026-11-02" });
    expect(normalizeImportValue(DATE, "2/11/2026")).toEqual({ ok: true, value: "2026-11-02" });
    expect(normalizeImportValue(DATE, "2026-1-2")).toEqual({ ok: true, value: "2026-01-02" });
    expect(normalizeImportValue(DATE, "31.02.2026")).toEqual({ ok: false, kind: "date" });
    expect(normalizeImportValue(DATE, "не-дата")).toEqual({ ok: false, kind: "date" });
    expect(normalizeImportValue(DATE, "")).toEqual({ ok: true, value: "" });
  });

  it("datetime normalizes to storage form, validates ranges", () => {
    expect(normalizeImportValue(field({ id: 12, name: "dt", caption: "ДТ", type: "datetime" }), "2026-11-02 14:30"))
      .toEqual({ ok: true, value: "2026-11-02 14:30" });
    expect(normalizeImportValue(field({ id: 12, name: "dt", caption: "ДТ", type: "datetime" }), "2026-11-02T14:30"))
      .toEqual({ ok: true, value: "2026-11-02 14:30" });
    expect(normalizeImportValue(field({ id: 12, name: "dt", caption: "ДТ", type: "datetime" }), "02.11.2026 9:05:33"))
      .toEqual({ ok: true, value: "2026-11-02 09:05:33" });
    expect(normalizeImportValue(field({ id: 12, name: "dt", caption: "ДТ", type: "datetime" }), "2026-11-02 25:00"))
      .toEqual({ ok: false, kind: "datetime" });
    expect(normalizeImportValue(field({ id: 12, name: "dt", caption: "ДТ", type: "datetime" }), "2026-11-02"))
      .toEqual({ ok: false, kind: "datetime" });
  });

  it("checkbox accepts ru/en spellings; empty defaults to 0", () => {
    expect(normalizeImportValue(CHECKBOX, "")).toEqual({ ok: true, value: "0" });
    expect(normalizeImportValue(CHECKBOX, "Да")).toEqual({ ok: true, value: "1" });
    expect(normalizeImportValue(CHECKBOX, "НЕТ")).toEqual({ ok: true, value: "0" });
    expect(normalizeImportValue(CHECKBOX, "true")).toEqual({ ok: true, value: "1" });
    expect(normalizeImportValue(CHECKBOX, "y")).toEqual({ ok: true, value: "1" });
    expect(normalizeImportValue(CHECKBOX, "3500.5")).toEqual({ ok: false, kind: "checkbox" });
  });

  it("preset-list matches options case-insensitively, normalized to config spelling", () => {
    expect(normalizeImportValue(LIST, "КУХНЯ")).toEqual({ ok: true, value: "Кухня" });
    expect(normalizeImportValue(LIST, "кладовая")).toEqual({ ok: false, kind: "option" });
    expect(normalizeImportValue(LIST, "")).toEqual({ ok: true, value: "" });
  });

  it("preset-checklist validates every item and joins in storage form", () => {
    expect(normalizeImportValue(CHECKLIST, "хрупкое, ТЯЖЁЛОЕ")).toEqual({ ok: true, value: "хрупкое,тяжёлое" });
    expect(normalizeImportValue(CHECKLIST, "хрупкое,мусор")).toEqual({ ok: false, kind: "option" });
    expect(normalizeImportValue(CHECKLIST, " , ")).toEqual({ ok: true, value: "" });
  });

  it("link-with-title stores bare URLs as link-JSON, round-trips stored JSON", () => {
    const lwt = field({ id: 13, name: "lwt", caption: "Ссылка", type: "link-with-title" });
    expect(normalizeImportValue(lwt, "https://example.com"))
      .toEqual({ ok: true, value: '{"title":"","link":"https://example.com"}' });
    expect(normalizeImportValue(lwt, '{"title":"Рецепт","link":"https://example.com"}'))
      .toEqual({ ok: true, value: '{"title":"Рецепт","link":"https://example.com"}' });
    expect(normalizeImportValue(lwt, "")).toEqual({ ok: true, value: "" });
  });

  it("unknown legacy types pass through raw", () => {
    const legacy = field({ id: 14, name: "legacy", caption: "Легаси", type: "dropdown-list", config: "a\nb" });
    expect(normalizeImportValue(legacy, "как есть ")).toEqual({ ok: true, value: "как есть" });
  });
});

describe("parseAssetImportSheet", () => {
  const fields = [NAME, QTY, COST, CHECKBOX];

  it("maps by header, validates cells, dedups against existing and within the file", () => {
    const plan = parseAssetImportSheet(
      {
        rows: [
          ["Запись", "Количество", "Стоимость", "Расходник"],
          ["Нож", "2", "100", "да"],
          ["Ложка", "3", "49,9", "нет"],
          ["Вилка", "abc", "30", "да"],
          ["Ложка", "5", "10", "да"],
          ["", "", "", ""],
        ],
      },
      fields,
      new Set(["нож"]),
      ["Запись"],
    );
    expect(plan.unmapped).toEqual([]);
    expect(plan.fileSkipped).toEqual([]);
    expect(plan.rows).toHaveLength(4);
    const [knife, spoon, fork, spoon2] = plan.rows;
    expect(knife?.status).toBe("duplicate");
    expect(spoon?.status).toBe("new");
    expect(spoon?.rowNumber).toBe(3);
    expect(spoon?.values).toEqual({ nazvanie: "Ложка", kolichestvo: "3", stoimost: "49.9", rashodnik: "0" });
    // Validation beats dedup: the bad row is an error, never a duplicate.
    expect(fork?.status).toBe("error");
    expect(fork?.issues).toEqual([{ kind: "number", field: "Количество", value: "abc" }]);
    // Same title again inside the file — a duplicate of the row above.
    expect(spoon2?.status).toBe("duplicate");
  });

  it("a numeric first row is data, not a header — positional title mapping", () => {
    const plan = parseAssetImportSheet(
      { rows: [["101", ""], ["102", ""]] },
      fields,
      new Set<string>(),
      ["Запись"],
    );
    expect(plan.rows).toHaveLength(2);
    expect(plan.rows[0]?.rowNumber).toBe(1);
    expect(plan.rows[0]?.values.nazvanie).toBe("101");
    expect(plan.rows[0]?.status).toBe("new");
  });

  it("reports unmapped and file columns without blocking the rest", () => {
    const plan = parseAssetImportSheet(
      { rows: [["Название", "Фото", "Прочее"], ["Нож", "x", "y"]] },
      [...fields, PHOTO],
      new Set<string>(),
      ["Запись"],
    );
    expect(plan.unmapped).toEqual(["Прочее"]);
    expect(plan.fileSkipped).toEqual(["Фото"]);
    expect(plan.rows).toHaveLength(1);
    expect(plan.rows[0]?.values).toEqual({ nazvanie: "Нож" });
  });

  it("rows without a title field never dedup and keep other values", () => {
    const noTitle = [QTY, COST, CHECKBOX];
    const plan = parseAssetImportSheet(
      { rows: [["Количество", "Стоимость"], ["1", "10"], ["1", "10"]] },
      noTitle,
      new Set<string>(),
      ["Запись"],
    );
    expect(plan.rows).toHaveLength(2);
    expect(plan.rows[0]?.title).toBe("");
    expect(plan.rows.every((row) => row.status === "new")).toBe(true);
  });

  it("an empty sheet yields an empty plan", () => {
    expect(parseAssetImportSheet({ rows: [] }, fields, new Set<string>(), ["Запись"]).rows).toHaveLength(0);
  });
});
