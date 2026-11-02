import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { UserfieldControl } from "@/modules/master-data/userfield-controls";
import type { Userfield } from "@/lib/grocy/schemas/custom";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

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

function renderControl(field: Userfield, onChange: (value: string) => void, value: string = "") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <UserfieldControl field={field} value={value} onChange={onChange} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  server.resetHandlers();
});

function openSelect() {
  const trigger = screen.getByRole("combobox", { name: "Состояние" });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

describe("UserfieldControl — inline add (integration, MSW)", () => {
  it("preset-checklist: toggles chips, adds a value on the fly and selects it", async () => {
    const onChange = vi.fn();
    const put = vi.fn<(body: unknown) => void>();
    server.use(
      http.get(
        `${ORIGIN}/api/grocy/objects/userfields/6`,
        () =>
          HttpResponse.json(
            rawField({ type: "preset-checklist", config: "Подарок\nЗастраховано\nНа гарантию\nПередать по наследству" }),
          ),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, async ({ request }) => {
        put(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderControl(makeField({ type: "preset-checklist", config: "Подарок\nЗастраховано\nНа гарантию\nПередать по наследству" }), onChange);

    // Тоггл чипа: значение — строка через запятую, как хранит Grocy.
    fireEvent.click(await screen.findByRole("button", { name: "Подарок" }));
    expect(onChange).toHaveBeenLastCalledWith("Подарок");

    // Инлайн-добавление: «Добавить» → ввод → Enter.
    fireEvent.click(screen.getByRole("button", { name: "Добавить значение…" }));
    const input = screen.getByLabelText("Добавить значение…");
    fireEvent.change(input, { target: { value: "  Гарантия  " } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith({
      config: "Подарок\nЗастраховано\nНа гарантию\nПередать по наследству\nГарантия",
    });
    expect(onChange).toHaveBeenLastCalledWith("Гарантия");

    // После коммита строка ввода закрылась.
    await waitFor(() => expect(screen.queryByPlaceholderText("Новое значение")).toBeNull());
  });

  it("preset-list: offers the add entry in the dropdown and appends to config", async () => {
    const onChange = vi.fn();
    const put = vi.fn<(body: unknown) => void>();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields/6`, () => HttpResponse.json(rawField())),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, async ({ request }) => {
        put(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderControl(makeField(), onChange);

    openSelect();
    fireEvent.click(await screen.findByRole("option", { name: /Добавить значение/ }));

    const input = await screen.findByLabelText("Добавить значение…");
    fireEvent.change(input, { target: { value: "Списание" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith({ config: "Отлично\nНорма\nЗаменить\nСписание" });
    expect(onChange).toHaveBeenLastCalledWith("Списание");
  });

  it("keeps the inline row open with no PUT when the server fails", async () => {
    const onChange = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userfields/6`, () => HttpResponse.json(rawField())),
      http.put(`${ORIGIN}/api/grocy/objects/userfields/6`, () =>
        HttpResponse.json({ error_message: "Error while saving" }, { status: 400 }),
      ),
    );
    renderControl(makeField({ type: "preset-checklist", config: "Подарок\nЗастраховано\nНа гарантию\nПередать по наследству" }), onChange);

    fireEvent.click(await screen.findByRole("button", { name: "Добавить значение…" }));
    const input = screen.getByLabelText("Добавить значение…");
    fireEvent.change(input, { target: { value: "Гарантия" } });
    fireEvent.keyDown(input, { key: "Enter" });

    await waitFor(() => expect(screen.getByLabelText("Добавить значение…")).toBeInTheDocument());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("link-with-title: edits emit grocy's JSON value on blur", () => {
    const onChange = vi.fn();
    renderControl(makeField({ type: "link-with-title", config: null }), onChange);

    fireEvent.change(screen.getByLabelText("Состояние — Название"), { target: { value: "Инструкция" } });
    fireEvent.change(screen.getByLabelText("Состояние — Ссылка"), { target: { value: "https://x.io" } });
    fireEvent.blur(screen.getByLabelText("Состояние — Ссылка"));

    expect(onChange).toHaveBeenLastCalledWith('{"title":"Инструкция","link":"https://x.io"}');
  });
});

describe("UserfieldControl — native simple types (iteration #22 regression)", () => {
  // The user hit "тип поля не распознан" on a field whose type WAS set:
  // text-single-line had no switch branch and fell into the unknown-type
  // fallback (the placeholder text). It must render as a plain text input.
  it("text-single-line renders a text input, not the unknown-type fallback", () => {
    const onChange = vi.fn();
    renderControl(makeField({ type: "text-single-line" }), onChange);
    const input = screen.getByRole("textbox", { name: "Состояние" });
    expect(input).toHaveAttribute("type", "text");
    expect(screen.queryByPlaceholderText("Значение (тип поля не распознан)")).not.toBeInTheDocument();
    fireEvent.change(input, { target: { value: "Гостиная" } });
    expect(onChange).toHaveBeenCalledWith("Гостиная");
  });

  it("truly unknown types keep the editable fallback (data from other clients)", () => {
    const onChange = vi.fn();
    renderControl(makeField({ type: "some-future-type" }), onChange);
    expect(screen.getByPlaceholderText("Значение (тип поля не распознан)")).toBeInTheDocument();
  });
});

describe("UserfieldControl — legacy values after a field type change (iteration #65)", () => {
  it("money field with prose storage renders a visible text input + hint, and stays editable", () => {
    const onChange = vi.fn();
    renderControl(makeField({ type: "number-currency", config: null }), onChange, "дорого");

    // The native number input would blank «дорого» — the fallback keeps it
    // visible as plain text with the explanatory hint.
    const input = screen.getByRole("textbox", { name: "Состояние" }) as HTMLInputElement;
    expect(input).toHaveAttribute("type", "text");
    expect(input.value).toBe("дорого");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Сохранённое значение не соответствует типу поля — показано как текст")).toBeInTheDocument();

    fireEvent.change(input, { target: { value: "1250.5" } });
    expect(onChange).toHaveBeenLastCalledWith("1250.5");
  });

  it("date field with non-ISO storage renders the text fallback too", () => {
    renderControl(makeField({ type: "date", config: null }), vi.fn(), "не-дата");
    const input = screen.getByRole("textbox", { name: "Состояние" }) as HTMLInputElement;
    expect(input).toHaveAttribute("type", "text");
    expect(input.value).toBe("не-дата");
  });

  it("checkbox with a non-binary legacy value renders the text fallback", () => {
    renderControl(makeField({ type: "checkbox", config: null }), vi.fn(), "3500.5");
    const input = screen.getByRole("textbox", { name: "Состояние" }) as HTMLInputElement;
    expect(input.value).toBe("3500.5");
    expect(screen.queryByRole("checkbox", { name: "Состояние" })).not.toBeInTheDocument();
  });

  it("conforming values keep the native controls (no regression)", () => {
    const onChange = vi.fn();
    renderControl(makeField({ type: "number-currency", config: null }), onChange, "3500.5");
    const input = screen.getByRole("spinbutton", { name: "Состояние" });
    expect(input).toHaveAttribute("type", "number");
    expect(screen.queryByText("Сохранённое значение не соответствует типу поля — показано как текст")).not.toBeInTheDocument();
  });

  it("list fields never hit the fallback — their own merged-option handling shows legacy values", () => {
    renderControl(makeField({ type: "preset-list", config: "опция1\nопция2" }), vi.fn(), "внезапно");
    // PresetListControl merges the missing value into the options — visible
    // as the select's displayed text.
    expect(screen.getByRole("combobox", { name: "Состояние" })).toHaveTextContent("внезапно");
  });
});
