import { describe, expect, it } from "vitest";
import {
  applyStatusFilter,
  countByStatus,
  diffRecordValues,
  findStatusField,
  isInactiveStatus,
  journalEntriesForAsset,
  recordTitle,
  STATUS_FILTER_ACTIVE,
  STATUS_FILTER_ALL,
  uniqueFieldName,
} from "@/modules/assets/lifecycle-logic";
import { journalEntityName, isJournalEntity } from "@/lib/grocy/schemas/custom";
import type { Userfield, UserobjectRow } from "@/lib/grocy/schemas/custom";

const TS = "2026-10-20 12:00:00";

function field(partial: Partial<Userfield>): Userfield {
  return {
    id: 1,
    entity: "userentity-x",
    name: "f",
    caption: "F",
    type: "text-single-line",
    show_as_column_in_tables: false,
    row_created_timestamp: TS,
    config: null,
    sort_number: null,
    input_required: false,
    default_value: null,
    ...partial,
  };
}

function row(id: number, values: Record<string, string>): UserobjectRow {
  return { id, userentity_id: 9, row_created_timestamp: TS, values };
}

describe("lifecycle-logic (unit)", () => {
  describe("findStatusField", () => {
    it("matches a list-type field named/captioned «статус»", () => {
      const byName = field({ name: "status", caption: "Статус", type: "preset-list" });
      const byCaption = field({ name: "sostoyanie", caption: "статус", type: "preset-list" });
      const withSuffix = field({ name: "status-2", caption: "Состояние", type: "preset-list" });
      expect(findStatusField([byName])).toBe(byName);
      expect(findStatusField([byCaption])).toBe(byCaption);
      expect(findStatusField([withSuffix])).toBe(withSuffix);
    });

    it("rejects non-list types and non-status names", () => {
      const text = field({ name: "status", caption: "Статус", type: "text-single-line" });
      const other = field({ name: "room", caption: "Где", type: "preset-list" });
      expect(findStatusField([text])).toBeNull();
      expect(findStatusField([other])).toBeNull();
      expect(findStatusField([])).toBeNull();
    });
  });

  describe("recordTitle", () => {
    const columns = [
      field({ name: "place", caption: "Где лежит", type: "text-single-line", show_as_column_in_tables: true }),
      field({ name: "state", caption: "Состояние", type: "preset-list", show_as_column_in_tables: true }),
    ];

    it("takes the first table column's value and falls back to #id", () => {
      expect(recordTitle(columns, row(12, { place: "Набор ножей — Кухня" }), () => "запись")).toBe("Набор ножей — Кухня");
      expect(recordTitle(columns, row(13, {}), (id) => `#${id}`)).toBe("#13");
      // A checkbox first column is not a usable title → fallback.
      expect(
        recordTitle(
          [field({ name: "ok", caption: "Ок", type: "checkbox", show_as_column_in_tables: true })],
          row(14, { ok: "1" }),
          (id) => `#${id}`,
        ),
      ).toBe("#14");
    });
  });

  describe("inactive statuses", () => {
    it("knows the sold/scrapped synonyms case-insensitively", () => {
      expect(isInactiveStatus("продан")).toBe(true);
      expect(isInactiveStatus("Списан")).toBe(true);
      expect(isInactiveStatus("sold")).toBe(true);
      expect(isInactiveStatus("Archived")).toBe(true);
    });

    it("keeps working statuses active", () => {
      expect(isInactiveStatus("в эксплуатации")).toBe(false);
      expect(isInactiveStatus("в ремонте")).toBe(false);
      expect(isInactiveStatus("")).toBe(false);
    });
  });

  it("uniqueFieldName appends numeric suffixes on collisions", () => {
    expect(uniqueFieldName("status", new Set())).toBe("status");
    expect(uniqueFieldName("status", new Set(["status"]))).toBe("status-2");
    expect(uniqueFieldName("status", new Set(["status", "status-2"]))).toBe("status-3");
  });

  describe("applyStatusFilter", () => {
    const statusField = field({ name: "status", type: "preset-list", config: "а\nпродан" });
    const rows = [row(1, { status: "а" }), row(2, { status: "продан" }), row(3, {})];

    it("«Активные» hides retired-like statuses but keeps empty statuses", () => {
      const active = applyStatusFilter(rows, statusField, STATUS_FILTER_ACTIVE);
      expect(active.map((item) => item.id)).toEqual([1, 3]);
    });

    it("«Все» and a null field keep everything", () => {
      expect(applyStatusFilter(rows, statusField, STATUS_FILTER_ALL)).toHaveLength(3);
      expect(applyStatusFilter(rows, null, STATUS_FILTER_ACTIVE)).toHaveLength(3);
    });

    it("a concrete value filters exactly to it", () => {
      expect(applyStatusFilter(rows, statusField, "продан").map((item) => item.id)).toEqual([2]);
    });
  });

  it("countByStatus skips empty values", () => {
    const statusField = field({ name: "status", type: "preset-list" });
    const counts = countByStatus(
      [row(1, { status: "а" }), row(2, { status: "а" }), row(3, { status: "б" }), row(4, {})],
      statusField,
    );
    expect(counts.get("а")).toBe(2);
    expect(counts.get("б")).toBe(1);
    expect(counts.has("")).toBe(false);
  });

  it("journalEntriesForAsset filters by asset_id and sorts newest first", () => {
    const rows = [
      row(7, { asset_id: "3" }),
      row(8, { asset_id: "4" }),
      {
        id: 9,
        userentity_id: 5,
        row_created_timestamp: "2026-10-21 10:00:00",
        values: { asset_id: "3" },
      },
    ];
    const entries = journalEntriesForAsset(rows, 3);
    expect(entries.map((entry) => entry.id)).toEqual([9, 7]);
  });

  it("journal entity naming and detection", () => {
    expect(journalEntityName(42)).toBe("journal-42");
    expect(isJournalEntity({ name: "journal-42" })).toBe(true);
    expect(isJournalEntity({ name: "home-inventory" })).toBe(false);
    expect(isJournalEntity({ name: "journal" })).toBe(false);
    expect(isJournalEntity({ name: "journal-x" })).toBe(false);
  });

  describe("diffRecordValues (iteration #40 — every field CRUD is journaled)", () => {
    const fields = [
      field({ id: 10, name: "name", caption: "Название" }),
      field({ id: 11, name: "room", caption: "Где лежит", type: "preset-list", config: "Кухня\nГостиная" }),
      field({ id: 12, name: "ok", caption: "Ок", type: "checkbox" }),
    ];

    it("update: reports only changed fields, with from/to", () => {
      const changes = diffRecordValues(
        fields,
        { name: "Пылесос", room: "Кухня", ok: "0" },
        { name: "Пылесос", room: "Гостиная", ok: "1" },
      );
      expect(changes.map((change) => change.field.name)).toEqual(["room", "ok"]);
      expect(changes.map((change) => [change.from, change.to])).toEqual([
        ["Кухня", "Гостиная"],
        ["0", "1"],
      ]);
    });

    it("update: a cleared value reports an empty «to»", () => {
      const changes = diffRecordValues(fields, { name: "Пылесос", room: "Кухня", ok: "1" }, {
        name: "",
        room: "Кухня",
        ok: "1",
      });
      expect(changes).toHaveLength(1);
      expect(changes[0]?.field.name).toBe("name");
      expect(changes[0]?.to).toBe("");
    });

    it("create: only fields the user actually filled are reported", () => {
      // «Ок» sits at its untouched checkbox default ("0") — not a change
      // worth a history row; «Название» was typed.
      const changes = diffRecordValues(fields, {}, { name: "Пылесос", room: "", ok: "0" });
      expect(changes).toHaveLength(1);
      expect(changes[0]?.field.name).toBe("name");
      expect(changes[0]?.from).toBe("");
      expect(changes[0]?.to).toBe("Пылесос");
    });

    it("a field added after the record was created reports only real input", () => {
      const changes = diffRecordValues([fields[1]!], {}, { room: "Кухня" });
      expect(changes).toHaveLength(1);
      expect(changes[0]?.to).toBe("Кухня");
    });

    it("values of fields without a live definition are never considered", () => {
      // A field deleted mid-session: its key may linger in the form state,
      // but there is no definition — nothing to journal or resurrect.
      const changes = diffRecordValues([fields[0]!], { name: "a", legacy: "x" }, { name: "a", legacy: "y" });
      expect(changes).toEqual([]);
    });
  });
});
