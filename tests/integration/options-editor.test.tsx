import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import ru from "@/i18n/messages/ru";
import { AppMessages } from "@/i18n/server";
import { FieldOptionsEditor, splitOptions } from "@/modules/assets/options-editor";

/** Options editor (iteration #23): real list items with +/− and a bulk-text mode. */

function renderEditor(options: string[], onChange: (next: string[]) => void) {
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <FieldOptionsEditor options={options} onChange={onChange} />
    </NextIntlClientProvider>,
  );
}

describe("FieldOptionsEditor", () => {
  it("renders one editable input per option", () => {
    renderEditor(["Отлично", "Норма", "Заменить"], vi.fn());
    expect(screen.getByRole("textbox", { name: "Вариант: Отлично" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Вариант: Норма" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Вариант: Заменить" })).toBeInTheDocument();
  });

  it("adds an option via the input + button (Enter commits)", () => {
    const onChange = vi.fn();
    renderEditor(["Норма"], onChange);
    const add = screen.getByRole("textbox", { name: "Добавить вариант" });
    fireEvent.change(add, { target: { value: "Заменить" } });
    fireEvent.keyDown(add, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith(["Норма", "Заменить"]);
    // The draft is consumed.
    expect(add).toHaveValue("");
  });

  it("renames an option in place", () => {
    const onChange = vi.fn();
    renderEditor(["Норма"], onChange);
    fireEvent.change(screen.getByRole("textbox", { name: "Вариант: Норма" }), { target: { value: "Как новое" } });
    expect(onChange).toHaveBeenCalledWith(["Как новое"]);
  });

  it("removes an option with the − button", () => {
    const onChange = vi.fn();
    renderEditor(["Отлично", "Норма"], onChange);
    fireEvent.click(screen.getByRole("button", { name: "Удалить вариант: Отлично" }));
    expect(onChange).toHaveBeenCalledWith(["Норма"]);
  });

  it("switches to the text mode and joins/splits lines like grocy", () => {
    const onChange = vi.fn();
    renderEditor(["Отлично", "Норма", "Заменить", "Ремонт", "Утиль"], onChange);
    // Five options → the editor opens in the bulk-text mode (see options.length > 3).
    fireEvent.click(screen.getByRole("button", { name: "По одному" }));
    expect(screen.getAllByRole("textbox", { name: "Вариант: Отлично" }).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: "Текстом" }));
    const area = screen.getByRole("textbox", { name: "Варианты" });
    expect(area).toHaveValue("Отлично\nНорма\nЗаменить\nРемонт\nУтиль");
    fireEvent.change(area, { target: { value: "Первый\n\n  Второй  \n" } });
    expect(onChange).toHaveBeenCalledWith(["Первый", "Второй"]);
  });

  it("shows the empty state when there are no options", () => {
    renderEditor([], vi.fn());
    expect(screen.getByText("Пока нет вариантов — добавьте первый")).toBeInTheDocument();
  });
});

describe("splitOptions", () => {
  it("splits a stored config into trimmed non-empty lines", () => {
    expect(splitOptions("a\r\nb\nc")).toEqual(["a", "b", "c"]);
    expect(splitOptions("  x  \n\ny")).toEqual(["x", "y"]);
    expect(splitOptions(null)).toEqual([]);
    expect(splitOptions(undefined)).toEqual([]);
  });
});
