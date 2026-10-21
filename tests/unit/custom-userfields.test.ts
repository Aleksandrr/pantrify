import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import {
  USERFIELD_TYPES,
  formatFileValue,
  sortUserfields,
  formatLinkValue,
  isChecklistUserfield,
  isFileUserfield,
  isListUserfield,
  joinChecklistValue,
  parseFileValue,
  parseLinkValue,
  splitChecklistValue,
  userfieldOptions,
  type Userfield,
} from "@/lib/grocy/schemas/custom";
import { addUserfieldListValue } from "@/lib/grocy/endpoints/custom";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

/** Parsed (client-side) field shape. */
function makeField(overrides: Partial<Userfield> = {}): Userfield {
  return {
    id: 6,
    entity: "userentity-home-inventory",
    name: "state",
    caption: "Состояние",
    type: "preset-list",
    show_as_column_in_tables: true,
    row_created_timestamp: "2026-10-19 06:19:26",
    config: "Отлично\nНорма\nЗаменить",
    sort_number: null,
    input_required: false,
    default_value: null,
    ...overrides,
  };
}

/** Raw API shape (bools as 0/1) for MSW handlers. */
function rawField(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 6,
    entity: "userentity-home-inventory",
    name: "state",
    caption: "Состояние",
    type: "preset-list",
    show_as_column_in_tables: 1,
    row_created_timestamp: "2026-10-19 06:19:26",
    config: "Отлично\nНорма\nЗаменить",
    sort_number: null,
    input_required: 0,
    default_value: null,
    ...overrides,
  };
}

afterEach(() => {
  server.resetHandlers();
});

describe("native userfield types (grocy 4.7.1)", () => {
  it("contains the complete native type set", () => {
    expect(USERFIELD_TYPES).toEqual([
      "text-single-line",
      "text-multi-line",
      "number-integral",
      "number-decimal",
      "number-currency",
      "date",
      "datetime",
      "checkbox",
      "preset-list",
      "preset-checklist",
      "link",
      "link-with-title",
      "file",
      "image",
    ]);
  });

  it("classifies list/checklist/file fields (incl. legacy dropdown-list)", () => {
    expect(isListUserfield(makeField({ type: "preset-list" }))).toBe(true);
    expect(isListUserfield(makeField({ type: "preset-checklist" }))).toBe(true);
    expect(isListUserfield(makeField({ type: "dropdown-list" }))).toBe(true);
    expect(isListUserfield(makeField({ type: "text-single-line" }))).toBe(false);
    expect(isChecklistUserfield(makeField({ type: "preset-checklist" }))).toBe(true);
    expect(isChecklistUserfield(makeField({ type: "preset-list" }))).toBe(false);
    expect(isFileUserfield(makeField({ type: "file" }))).toBe(true);
    expect(isFileUserfield(makeField({ type: "image" }))).toBe(true);
    expect(isFileUserfield(makeField({ type: "link" }))).toBe(false);
  });
});

describe("userfieldOptions (config list)", () => {
  it("splits on LF, CRLF and CR like grocy's blade template", () => {
    expect(userfieldOptions(makeField({ config: "a\nb\nc" }))).toEqual(["a", "b", "c"]);
    expect(userfieldOptions(makeField({ config: "a\r\nb\rc" }))).toEqual(["a", "b", "c"]);
    expect(userfieldOptions(makeField({ config: "  a \n\nb\n" }))).toEqual(["a", "b"]);
  });

  it("returns an empty list for a null config", () => {
    expect(userfieldOptions(makeField({ config: null }))).toEqual([]);
  });
});

describe("preset-checklist value (comma-joined)", () => {
  it("round-trips a selection", () => {
    expect(joinChecklistValue(["Подарок", "На гарантию"])).toBe("Подарок,На гарантию");
    expect(splitChecklistValue("Подарок,На гарантию")).toEqual(["Подарок", "На гарантию"]);
  });

  it("trims and drops empty parts", () => {
    expect(splitChecklistValue(" a , , b ,,")).toEqual(["a", "b"]);
    expect(splitChecklistValue("")).toEqual([]);
  });
});

describe("link-with-title value (JSON)", () => {
  it("parses and formats grocy's { title, link } JSON", () => {
    expect(parseLinkValue('{"title":"Инструкция","link":"https://x.io"}')).toEqual({
      title: "Инструкция",
      link: "https://x.io",
    });
    expect(formatLinkValue({ title: "Инструкция", link: "https://x.io" })).toBe(
      '{"title":"Инструкция","link":"https://x.io"}',
    );
  });

  it("falls back to a bare link on non-JSON or malformed values", () => {
    expect(parseLinkValue("https://x.io")).toEqual({ title: "", link: "https://x.io" });
    expect(parseLinkValue('{"title":42}')).toEqual({ title: "", link: '{"title":42}' });
    expect(parseLinkValue("")).toEqual({ title: "", link: "" });
    expect(formatLinkValue({ title: "", link: "" })).toBe("");
  });
});

describe("file/image value (b64_name_b64_display)", () => {
  it("round-trips a UTF-8 file name", () => {
    const value = formatFileValue({ storedName: "ab12cd34.pdf", displayName: "Инструкция.pdf" });
    expect(parseFileValue(value)).toEqual({ storedName: "ab12cd34.pdf", displayName: "Инструкция.pdf" });
  });

  it("rejects values that are not the b64_b64 pair", () => {
    expect(parseFileValue("")).toBeNull();
    expect(parseFileValue("onlyonepart")).toBeNull();
    expect(parseFileValue("_")).toBeNull();
    expect(parseFileValue("!!!_???")).toBeNull();
  });
});

describe("addUserfieldListValue (inline add)", () => {
  it("appends the value to the fresh server-side config", async () => {
    let putBody: unknown;
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields/6`, () => HttpResponse.json(rawField())),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, async ({ request }) => {
        putBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const option = await addUserfieldListValue(6, "  Новое  ");
    expect(option).toBe("Новое");
    expect(putBody).toEqual({ config: "Отлично\nНорма\nЗаменить\nНовое" });
  });

  it("re-reads the definition so concurrent config edits survive", async () => {
    let putBody: unknown;
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields/6`, () =>
        HttpResponse.json(rawField({ config: "Отлично\nНорма\nЗаменить\nЧужое" })),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, async ({ request }) => {
        putBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const option = await addUserfieldListValue(6, "Новое");
    expect(option).toBe("Новое");
    expect(putBody).toEqual({ config: "Отлично\nНорма\nЗаменить\nЧужое\nНовое" });
  });

  it("is idempotent for an existing option (case-insensitive) and sends no PUT", async () => {
    let putSeen = false;
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields/6`, () => HttpResponse.json(rawField())),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, () => {
        putSeen = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const option = await addUserfieldListValue(6, "норма");
    expect(option).toBe("Норма");
    expect(putSeen).toBe(false);
  });

  it("resolves to an empty string for whitespace-only input", async () => {
    const option = await addUserfieldListValue(6, "   ");
    expect(option).toBe("");
  });
});

/** Display order (iteration #22): mirrors Grocy's UserfieldsService::GetFields
 *  — orderBy sort_number with SQLite NULLs FIRST, stable id tiebreak. */
describe("sortUserfields", () => {
  it("orders by sort_number, NULLs first (SQLite ASC semantics)", () => {
    const unnumbered = makeField({ id: 5, sort_number: null });
    const numbered = makeField({ id: 6, sort_number: 2 });
    const first = makeField({ id: 7, sort_number: 1 });
    expect(sortUserfields([numbered, unnumbered, first]).map((f) => f.id)).toEqual([5, 7, 6]);
  });

  it("falls back to id order when no field is numbered", () => {
    const a = makeField({ id: 12, sort_number: null });
    const b = makeField({ id: 10, sort_number: null });
    const c = makeField({ id: 11, sort_number: null });
    expect(sortUserfields([a, b, c]).map((f) => f.id)).toEqual([10, 11, 12]);
  });

  it("breaks equal sort numbers by id and never mutates the input", () => {
    const a = makeField({ id: 20, sort_number: 1 });
    const b = makeField({ id: 19, sort_number: 1 });
    const input = [a, b];
    expect(sortUserfields(input).map((f) => f.id)).toEqual([19, 20]);
    expect(input.map((f) => f.id)).toEqual([20, 19]);
  });

  it("handles an empty list", () => {
    expect(sortUserfields([])).toEqual([]);
  });
});
