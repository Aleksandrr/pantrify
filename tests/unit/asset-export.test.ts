import { describe, expect, it } from "vitest";
import { buildAssetExportRows } from "@/modules/assets/asset-export";
import { importTitleField } from "@/modules/assets/asset-import";
import { formatFileValue, type Userfield } from "@/lib/grocy/schemas/custom";

/** Export of ALL section fields (iteration #67 — «не только видимые»):
 *  «Запись» + every field in display order, RAW storage values for the
 *  round trip, display names for file/image fields. */

function field(
  id: number,
  name: string,
  caption: string,
  type: Userfield["type"],
  showAsColumn = false,
  config: string | null = null,
): Userfield {
  return {
    id,
    entity: "userentity-qaexport",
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

const fields = [
  field(1, "nazvanie", "Название", "text-single-line", true),
  field(2, "primechanie", "Примечание", "text-multi-line"),
  field(3, "stoimost", "Стоимость", "number-currency"),
  field(4, "data", "Дата", "date"),
  field(5, "ssylka", "Ссылка", "link-with-title"),
  field(6, "foto", "Фото", "image"),
  field(7, "spisok", "Список", "preset-checklist", false, "Опция 1\nОпция 2"),
];

describe("buildAssetExportRows", () => {
  it("exports EVERY field, not only the visible table columns", () => {
    const rows = buildAssetExportRows(fields, [], "Запись", () => "Запись 0");
    // «Запись» + all six non-title fields — hidden ones included.
    expect(rows[0]).toEqual(["Запись", "Примечание", "Стоимость", "Дата", "Ссылка", "Фото", "Список"]);
  });

  it("exports RAW storage values (round-trip), file fields as names", () => {
    const foto = formatFileValue({ storedName: "photo-9.jpg", displayName: "фото.jpg" });
    const rows = buildAssetExportRows(
      fields,
      [
        {
          id: 9,
          values: {
            nazvanie: "Нож",
            primechanie: "строка 1\nстрока 2",
            stoimost: "3500.5",
            data: "2026-11-02",
            ssylka: '{"title":"Обзор","link":"https://example.com"}',
            foto,
            spisok: "Опция 1,Опция 2",
          },
        },
      ],
      "Запись",
      () => "Запись 0",
    );
    expect(rows[1]).toEqual([
      "Нож",
      "строка 1\nстрока 2",
      "3500.5", // NOT «3 500,50 $» — formatted money would not re-import
      "2026-11-02",
      '{"title":"Обзор","link":"https://example.com"}', // full JSON, not the title
      "фото.jpg", // file field → display name only
      "Опция 1,Опция 2", // stored join, not the «, » display form
    ]);
  });

  it("exports an empty title cell when the title value is missing (round trip)", () => {
    const rows = buildAssetExportRows(fields, [{ id: 12, values: { stoimost: "5" } }], "Запись", () => "Запись 12");
    expect(rows[1]?.[0]).toBe("");
  });

  it("falls back to «Запись {id}» when the section has no title field", () => {
    // No show_as_column fields → importTitleField is null; every field
    // (hidden ones included) exports in display order.
    const noTitle = fields.filter((f) => f.show_as_column_in_tables !== true);
    expect(importTitleField(noTitle)).toBeNull();
    const rows = buildAssetExportRows(noTitle, [{ id: 31, values: {} }], "Запись", (id) => `Запись ${id}`);
    expect(rows[0]).toEqual(["Запись", "Примечание", "Стоимость", "Дата", "Ссылка", "Фото", "Список"]);
    expect(rows[1]?.[0]).toBe("Запись 31");
  });

  it("keeps hostile values verbatim — export neutralizes, never rewrites", () => {
    const rows = buildAssetExportRows(
      fields,
      [{ id: 40, values: { nazvanie: "=cmd|'/c calc'!A0", primechanie: "<script>alert(1)</script>" } }],
      "Запись",
      () => "Запись 0",
    );
    expect(rows[1]?.[0]).toBe("=cmd|'/c calc'!A0");
    expect(rows[1]?.[1]).toBe("<script>alert(1)</script>");
  });
});
