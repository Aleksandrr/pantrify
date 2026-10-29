import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { QrBatchDialog, type QrBatchLabel } from "@/components/qr/qr-batch-dialog";

/**
 * Batch QR dialog — print settings (iteration #51): the sheet layout is
 * tunable right in the dialog (size, columns, copies, ECC, captions, cut
 * lines), the preview mirrors the sheet, and the preferences survive a
 * remount via localStorage.
 */

const STORAGE_KEY = "kladovaya-qr-print-settings";

const items: QrBatchLabel[] = [
  {
    key: 1,
    title: "Cookies",
    subtitle: "Склад",
    payload: "http://192.168.1.99:3000/?view=product&id=29",
  },
  {
    key: 2,
    title: "Milk",
    subtitle: "Склад",
    payload: "http://192.168.1.99:3000/?view=product&id=7",
  },
];

function renderDialog() {
  const { container } = render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QrBatchDialog items={items} onClose={() => undefined} />
    </NextIntlClientProvider>,
  );
  return container;
}

/** Radix Select opens on pointerDown+click (the project's jsdom pattern). */
function openSelect(name: string) {
  const trigger = screen.getByRole("combobox", { name });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false });
  fireEvent.click(trigger);
}

function selectOption(name: string, option: string) {
  openSelect(name);
  fireEvent.click(screen.getByRole("option", { name: option }));
}

function figures(): HTMLElement[] {
  return screen.getAllByRole("listitem");
}

beforeEach(() => {
  window.localStorage.removeItem(STORAGE_KEY);
});

describe("QrBatchDialog — print settings (integration)", () => {
  it("shows the settings panel with the historic defaults and the plain grid", () => {
    renderDialog();

    expect(screen.getByRole("heading", { name: "QR-этикетки · 2" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Настройки печати" })).toBeInTheDocument();

    // Selects carry the defaults: 45 mm, 3 columns, 1 copy, ECC M.
    expect(screen.getByRole("combobox", { name: "Размер кода" })).toHaveTextContent("45 мм");
    expect(screen.getByRole("combobox", { name: "Колонок" })).toHaveTextContent("3");
    expect(screen.getByRole("combobox", { name: "Копий каждой" })).toHaveTextContent("1");
    expect(screen.getByRole("combobox", { name: "Надёжность кода" })).toHaveTextContent("Средняя (M)");

    // Captions on, cut lines off; the total counts the unique labels.
    expect(screen.getByRole("switch", { name: "Названия" })).toBeChecked();
    expect(screen.getByRole("switch", { name: "Линии отреза" })).not.toBeChecked();
    expect(screen.getByText("Итого на лист: 2 этикетки")).toBeInTheDocument();

    expect(figures()).toHaveLength(2);
    expect(screen.getByRole("img", { name: "Cookies · Склад" })).toBeInTheDocument();
    expect(figures()[0]).not.toHaveClass("border-dashed");
    // The historic 45 mm cap of the preview wrapper (the dialog renders
    // in a body-level Radix portal, not in the render container).
    expect(document.querySelector('[role="img"]')).toHaveClass("max-w-[160px]");
  });

  it("changes the code size and persists it to localStorage", () => {
    renderDialog();

    selectOption("Размер кода", "60 мм");

    // The preview wrapper widens together with the paper size…
    expect(document.querySelector('[role="img"]')).toHaveClass("max-w-[210px]");
    // …and the preference is already on disk (no "Save" step).
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}")).toMatchObject({ size: 60 });
  });

  it("tiles the copies of every label and reports the sheet total", () => {
    renderDialog();

    selectOption("Копий каждой", "3");

    expect(figures()).toHaveLength(6);
    expect(screen.getAllByRole("img", { name: "Cookies · Склад" })).toHaveLength(3);
    expect(screen.getAllByRole("img", { name: "Milk · Склад" })).toHaveLength(3);
    expect(screen.getByText(/Итого на лист: 6 этикеток/)).toBeInTheDocument();
    expect(screen.getByText(/2 × 3/)).toBeInTheDocument();
  });

  it("hides the captions when «Названия» is switched off", () => {
    renderDialog();

    fireEvent.click(screen.getByRole("switch", { name: "Названия" }));

    // QR-only labels: the codes stay, the human-readable titles do not.
    expect(figures()).toHaveLength(2);
    expect(screen.queryByText("Cookies")).not.toBeInTheDocument();
    expect(screen.queryByText("Milk")).not.toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cookies · Склад" })).toBeInTheDocument();
  });

  it("draws the dashed cut guides when «Линии отреза» is switched on", () => {
    renderDialog();

    fireEvent.click(screen.getByRole("switch", { name: "Линии отреза" }));

    expect(figures()[0]).toHaveClass("border-dashed");
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}")).toMatchObject({ cutLines: true });
  });

  it("re-renders the codes with a denser pattern at the maximum ECC", () => {
    renderDialog();
    const viewBox = () => document.querySelector('[role="img"] svg')?.getAttribute("viewBox") ?? "";

    const before = viewBox();
    selectOption("Надёжность кода", "Максимальная (H)");

    // Same payload, more error correction → more modules in the viewBox.
    expect(viewBox()).not.toBe(before);
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}")).toMatchObject({ ecc: "H" });
  });

  it("restores the persisted settings on the next open", () => {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ size: 25, columns: 5, copies: 2, ecc: "Q", showNames: false, cutLines: true }),
    );
    renderDialog();

    expect(screen.getByRole("combobox", { name: "Размер кода" })).toHaveTextContent("25 мм");
    expect(screen.getByRole("combobox", { name: "Колонок" })).toHaveTextContent("5");
    expect(screen.getByRole("combobox", { name: "Копий каждой" })).toHaveTextContent("2");
    expect(screen.getByRole("combobox", { name: "Надёжность кода" })).toHaveTextContent("Высокая (Q)");
    expect(screen.getByRole("switch", { name: "Названия" })).not.toBeChecked();
    expect(figures()).toHaveLength(4);
    expect(figures()[0]).toHaveClass("border-dashed");
    // The preview grid follows the stored column count.
    expect(screen.getByRole("list")).toHaveClass("grid-cols-5");
  });

  it("falls back to the defaults when the stored blob is corrupt", () => {
    window.localStorage.setItem(STORAGE_KEY, "{not json");
    renderDialog();

    expect(screen.getByRole("combobox", { name: "Размер кода" })).toHaveTextContent("45 мм");
    expect(screen.getByRole("combobox", { name: "Надёжность кода" })).toHaveTextContent("Средняя (M)");
  });

  it("prints the sheet portal with the chosen size and all the copies", async () => {
    const printMock = vi.fn();
    window.print = printMock as unknown as typeof window.print;
    renderDialog();
    selectOption("Копий каждой", "2");
    selectOption("Размер кода", "35 мм");

    fireEvent.click(screen.getByRole("button", { name: "Печать" }));

    const sheetBox: { el: Element | null } = { el: null };
    await waitFor(() => {
      expect(printMock).toHaveBeenCalled();
      sheetBox.el = document.querySelector(".print-sheet-batch");
      expect(sheetBox.el).not.toBeNull();
    });

    // The size travels to the print CSS as --qr-mm…
    expect(sheetBox.el?.getAttribute("style") ?? "").toMatch(/--qr-mm:\s*35mm/);
    // …and every copy of every label reaches the paper.
    expect(sheetBox.el?.querySelectorAll("figure")).toHaveLength(4);
  });
});
