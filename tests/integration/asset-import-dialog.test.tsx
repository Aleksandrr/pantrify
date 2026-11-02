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
 *  PUT /userfields/userentity-{name}/{id}. */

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
