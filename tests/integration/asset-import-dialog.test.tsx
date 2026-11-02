import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { AssetImportDialog } from "@/modules/assets/asset-import-dialog";
import type { Userentity, UserobjectRow, Userfield } from "@/lib/grocy/schemas/custom";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

/** Record import for a custom asset section (iteration #66): CSV into the
 *  XLSX pipeline — caption/title-header mapping, per-type validation,
 *  duplicate detection, mass creation through POST /objects/userobjects +
 *  PUT /userfields/userentity-{name}/{id}.
 *
 *  Iteration #67: duplicate MODE (skip/update — the round trip PUTs onto
 *  the existing record), hostile-link rejection and localized reader caps. */

const entity: Userentity = {
  id: 7,
  name: "qaimport",
  caption: "QA импорт",
  description: null,
  show_in_sidebar_menu: false,
  icon_css_class: null,
  row_created_timestamp: "2026-11-02 00:00:00",
};

function field(
  id: number,
  name: string,
  caption: string,
  type: Userfield["type"],
  showAsColumn = false,
): Userfield {
  return {
    id,
    entity: "userentity-qaimport",
    name,
    caption,
    type,
    show_as_column_in_tables: showAsColumn,
    row_created_timestamp: "2026-11-02 00:00:00",
    config: null,
    sort_number: null,
    input_required: false,
    default_value: null,
  };
}

const fields = [
  field(1, "nazvanie", "Название", "text-single-line", true),
  field(2, "kolichestvo", "Количество", "number-integral"),
  field(3, "stoimost", "Стоимость", "number-currency"),
  field(4, "rashodnik", "Расходник", "checkbox"),
];

const rows: UserobjectRow[] = [
  {
    id: 21,
    userentity_id: 7,
    row_created_timestamp: "2026-11-02 00:00:00",
    values: { nazvanie: "Нож" },
  },
];

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <AssetImportDialog entity={entity} fields={fields} rows={rows} onClose={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function pickCsv(text: string): void {
  const input = document.querySelector('input[type="file"]');
  expect(input).not.toBeNull();
  fireEvent.change(input as HTMLInputElement, {
    target: { files: [new File([new TextEncoder().encode(text)], "records.csv", { type: "text/csv" })] },
  });
}

describe("AssetImportDialog CSV (integration, MSW)", () => {
  it("previews with validation and duplicates, then creates only the valid new row", async () => {
    const createdObjects: unknown[] = [];
    const putValues: { id: string; body: unknown }[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, async ({ request }) => {
        createdObjects.push(await request.json());
        return HttpResponse.json({ created_object_id: "101" });
      }),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-qaimport/:id`, async ({ request, params }) => {
        putValues.push({ id: String(params.id), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDialog();

    pickCsv("Запись;Количество;Стоимость;Расходник\nНож;2;100;да\nЛожка;3;49,9;нет\nВилка;abc;30;да\n");

    // Preview: Нож is a duplicate of the existing record, Вилка has a type
    // error, Ложка is the only importable row.
    expect(await screen.findByText("Ложка")).toBeInTheDocument();
    expect(screen.getByText("Нож")).toBeInTheDocument();
    expect(screen.getByText(/«abc» — не число/)).toBeInTheDocument();
    const status = screen.getByRole("status").textContent ?? "";
    expect(status).toContain("Строк: 3");
    expect(status).toContain("новых: 1");
    expect(status).toContain("дублей: 1");
    expect(status).toContain("ошибок: 1");

    await fireEvent.click(screen.getByRole("button", { name: "Импортировать 1 запись" }));
    await waitFor(() => {
      expect(screen.getByText("Импортировано: 1, пропущено: 2")).toBeInTheDocument();
    });
    // A finished import locks the button — a second click would re-create
    // the same rows (re-pick the file to import again).
    expect(screen.getByRole("button", { name: "Импортировать 1 запись" })).toBeDisabled();
    expect(createdObjects).toEqual([{ userentity_id: 7 }]);
    expect(putValues).toHaveLength(1);
    expect(putValues[0]?.id).toBe("101");
    expect(putValues[0]?.body).toEqual({ nazvanie: "Ложка", kolichestvo: "3", stoimost: "49.9", rashodnik: "0" });
  });

  it("reports an empty file instead of crashing", async () => {
    renderDialog();
    pickCsv("");
    expect(await screen.findByText("В файле нет строк с данными")).toBeInTheDocument();
  });

  it("reports unmapped columns without blocking the mapped ones", async () => {
    const putValues: unknown[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, () =>
        HttpResponse.json({ created_object_id: "102" }),
      ),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-qaimport/:id`, async ({ request }) => {
        putValues.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDialog();
    pickCsv("Название;ЧтоЭто\nКастрюля;x\n");
    expect(await screen.findByText("Кастрюля")).toBeInTheDocument();
    expect(screen.getByText("Колонки без полей (пропущены): ЧтоЭто")).toBeInTheDocument();
    await fireEvent.click(screen.getByRole("button", { name: "Импортировать 1 запись" }));
    await waitFor(() => {
      expect(screen.getByText("Импортировано: 1, пропущено: 0")).toBeInTheDocument();
    });
    // Only the mapped field is sent — unmapped columns never reach Grocy.
    expect(putValues).toEqual([{ nazvanie: "Кастрюля" }]);
  });
});

describe("AssetImportDialog duplicates mode (integration, MSW)", () => {
  it("updates the existing record when «Обновлять существующие» is on", async () => {
    const objectPuts: { id: string; body: unknown }[] = [];
    const fieldPuts: { id: string; body: unknown }[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, () =>
        HttpResponse.json({ created_object_id: "103" }),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/userobjects/:id`, async ({ request, params }) => {
        objectPuts.push({ id: String(params.id), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-qaimport/:id`, async ({ request, params }) => {
        fieldPuts.push({ id: String(params.id), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDialog();

    // Нож already exists (id 21) — a duplicate; Ложка is new.
    pickCsv("Запись;Количество;Стоимость;Расходник\nНож;7;250;да\nЛожка;3;49,9;нет\n");
    expect(await screen.findByText("Нож")).toBeInTheDocument();
    // Skip mode by default: the duplicate shows as «дубль», 1 importable row.
    expect(screen.getByText("дубль")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Импортировать 1 запись" })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Обновлять существующие" }));
    // Update mode: the pill flips to «обновит», both rows are pending.
    expect(screen.getByText("обновит")).toBeInTheDocument();
    const status = screen.getByRole("status").textContent ?? "";
    expect(status).toContain("обновится: 1");
    expect(
      screen.getByText(
        "Найденные записи обновляются значениями из файла: пустая ячейка очищает поле, последняя строка в файле побеждает",
      ),
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole("button", { name: "Импортировать 2 записи" }));
    await waitFor(() => {
      expect(screen.getByText("Импортировано: создано 1, обновлено 1, пропущено: 0")).toBeInTheDocument();
    });
    // The duplicate went onto the EXISTING record (PUT /userobjects/21),
    // the new one through POST; values PUT for both ids.
    expect(objectPuts).toEqual([{ id: "21", body: { userentity_id: 7 } }]);
    expect(fieldPuts.map((entry) => entry.id).sort()).toEqual(["103", "21"]);
    expect(fieldPuts.find((entry) => entry.id === "21")?.body).toEqual({
      nazvanie: "Нож",
      kolichestvo: "7",
      stoimost: "250",
      rashodnik: "1",
    });
  });

  it("in-file duplicate updates the record the earlier row just created (last wins)", async () => {
    const fieldPuts: { id: string; body: unknown }[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, () =>
        HttpResponse.json({ created_object_id: "104" }),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/userobjects/:id`, () =>
        new HttpResponse(null, { status: 204 }),
      ),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-qaimport/:id`, async ({ request, params }) => {
        fieldPuts.push({ id: String(params.id), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderDialog();
    pickCsv("Запись;Количество\nВилка;2\nВилка;9\n");
    // Both rows show in the preview (same title, two rows in the file).
    expect(await screen.findAllByText("Вилка")).toHaveLength(2);
    // The mode selector appears with the preview — flip it to update.
    await fireEvent.click(screen.getByRole("button", { name: "Обновлять существующие" }));
    await fireEvent.click(screen.getByRole("button", { name: "Импортировать 2 записи" }));
    await waitFor(() => {
      expect(screen.getByText("Импортировано: создано 1, обновлено 1, пропущено: 0")).toBeInTheDocument();
    });
    // Same id for both rows: the second row PUT onto the first one's record.
    expect(fieldPuts).toHaveLength(2);
    expect(fieldPuts[0]?.body).toEqual({ nazvanie: "Вилка", kolichestvo: "2" });
    expect(fieldPuts[1]?.body).toEqual({ nazvanie: "Вилка", kolichestvo: "9" });
    expect(fieldPuts[0]?.id).toBe(fieldPuts[1]?.id);
  });
});

describe("AssetImportDialog hostile input (integration, MSW)", () => {
  it("refuses javascript: links with a localized error", async () => {
    const hostile = [
      fields[0]!,
      { ...fields[0]!, id: 5, name: "ssylka", caption: "Ссылка", type: "link" as const },
    ];
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <AssetImportDialog entity={entity} fields={hostile} rows={[]} onClose={() => undefined} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );
    pickCsv("Запись;Ссылка\nНож;javascript:alert(1)\n");
    expect(await screen.findByText(/небезопасная ссылка/)).toBeInTheDocument();
    expect(screen.getByText(/javascript:alert\(1\)/)).toBeInTheDocument();
    expect(screen.getByText("ошибка")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Импортировать 0 записей" })).toBeDisabled();
  });

  it("localizes reader-limit failures instead of raw errors", async () => {
    renderDialog();
    const input = document.querySelector('input[type="file"]');
    expect(input).not.toBeNull();
    fireEvent.change(input as HTMLInputElement, {
      target: { files: [new File([new Uint8Array(10 * 1024 * 1024 + 1)], "huge.csv", { type: "text/csv" })] },
    });
    expect(await screen.findByText("Файл слишком большой — лимит 10 МБ")).toBeInTheDocument();
  });
});
