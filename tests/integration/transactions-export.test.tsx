import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { TransactionsView } from "@/modules/stock/transactions-view";
import { registerDefaultHandlers, server } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-21 12:00:00";

vi.mock("@/lib/xlsx", () => ({
  downloadXlsx: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("@/lib/csv", () => ({
  downloadCsv: vi.fn(),
}));
const { downloadXlsx } = await import("@/lib/xlsx");
const { downloadCsv } = await import("@/lib/csv");

/** Journal selection & export (iteration #25): checkboxes in every layout,
 *  XLSX + CSV buttons over the selected rows, filters reset the selection. */

function productFixture(id: number, name: string): Record<string, unknown> {
  return {
    id,
    name,
    description: null,
    product_group_id: null,
    active: 1,
    location_id: null,
    shopping_location_id: null,
    qu_id_purchase: 3,
    qu_id_stock: 3,
    qu_id_consume: null,
    qu_id_price: null,
    min_stock_amount: 0,
    default_best_before_days: 0,
    default_best_before_days_after_open: 0,
    default_best_before_days_after_freezing: 0,
    default_best_before_days_after_thawing: 0,
    picture_file_name: null,
    enable_tare_weight_handling: 0,
    tare_weight: 0,
    not_check_stock_fulfillment_for_recipes: 0,
    parent_product_id: null,
    calories: null,
    cumulate_min_stock_amount_of_sub_products: 0,
    due_type: 1,
    quick_consume_amount: 1,
    quick_open_amount: 1,
    hide_on_stock_overview: 0,
    default_stock_label_type: 0,
    should_not_be_frozen: 0,
    treat_opened_as_out_of_stock: 0,
    no_own_stock: 0,
    default_consume_location_id: null,
    move_on_open: 0,
    auto_reprint_stock_label: 0,
    disable_open: 0,
    default_purchase_price_type: null,
    row_created_timestamp: TS,
    userfields: null,
  };
}

function journalEntry(overrides: Record<string, unknown>): Record<string, unknown> {
  return {
    id: 1,
    product_id: 1,
    amount: 2,
    best_before_date: "2026-11-01",
    purchased_date: null,
    used_date: null,
    spoiled: 0,
    stock_id: null,
    transaction_type: "purchase",
    price: 1.25,
    undone: 0,
    undone_timestamp: null,
    opened_date: null,
    location_id: null,
    recipe_id: null,
    correlation_id: null,
    transaction_id: "trx-1",
    stock_row_id: null,
    shopping_location_id: null,
    user_id: null,
    row_created_timestamp: TS,
    note: null,
    ...overrides,
  };
}

function renderJournal() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <TransactionsView onOpenProduct={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function registerHandlers(): void {
  registerDefaultHandlers(ORIGIN);
  server.use(
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json([
        { id: 1, username: "Demo User", first_name: null, last_name: null, display_name: "Demo User", picture_file_name: null, row_created_timestamp: TS },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/user/settings`, () => HttpResponse.json({})),
    http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
      HttpResponse.json([{ id: 1, name: "ADMIN", parent: null }]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () => HttpResponse.json([{ permission_id: 1, user_id: 1 }])),
    http.get(`${ORIGIN}/api/grocy/objects/products`, () =>
      HttpResponse.json([productFixture(1, "Молоко")]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/stock_log`, () =>
      HttpResponse.json([
        journalEntry({ id: 1, product_id: 1, amount: 2, transaction_type: "purchase", transaction_id: "trx-1" }),
        journalEntry({ id: 2, product_id: 1, amount: 1, transaction_type: "consume", transaction_id: "trx-2" }),
        journalEntry({ id: 3, product_id: 1, amount: 5, transaction_type: "purchase", transaction_id: "trx-3" }),
      ]),
    ),
  );
}

describe("TransactionsView — selection & export (iteration #25)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("selects rows and exports them as XLSX and CSV", async () => {
    registerHandlers();
    renderJournal();

    // Card rows render with one checkbox per entry (the layout default).
    const checkboxes = await screen.findAllByRole("checkbox");
    expect(checkboxes).toHaveLength(3);
    const firstEntry = checkboxes[0];
    if (firstEntry === undefined) throw new Error("entry checkbox not found");

    fireEvent.click(firstEntry);
    expect(await screen.findByText("Выбрана 1 строка")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "XLSX" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CSV" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "CSV" }));
    await waitFor(() => {
      expect(downloadCsv).toHaveBeenCalledTimes(1);
    });
    const csvCall = vi.mocked(downloadCsv).mock.calls[0];
    if (csvCall === undefined) throw new Error("downloadCsv was not called");
    const [rows, fileName] = csvCall;
    // Header + the single selected row, with the consume sign flip absent (purchase).
    expect(rows[0]).toEqual(["Продукт", "Кол-во", "Тип", "Время"]);
    expect(rows[1]).toEqual(["Молоко", 2, "Покупка", TS]);
    expect(String(fileName)).toContain("Журнал операций");
    // The export clears the selection — the bar disappears.
    await waitFor(() => {
      expect(screen.queryByText(/Выбран[ао] \d+/)).not.toBeInTheDocument();
    });

    const fresh = screen.getAllByRole("checkbox");
    fireEvent.click(fresh[0] ?? (() => { throw new Error("checkbox 0"); })());
    fireEvent.click(fresh[1] ?? (() => { throw new Error("checkbox 1"); })());
    fireEvent.click(screen.getByRole("button", { name: "XLSX" }));
    await waitFor(() => {
      expect(downloadXlsx).toHaveBeenCalledTimes(1);
    });
    const xlsxCall = vi.mocked(downloadXlsx).mock.calls[0];
    if (xlsxCall === undefined) throw new Error("downloadXlsx was not called");
    expect(xlsxCall[0][0]?.rows).toHaveLength(3);
  });

  it("drops the selection when a column filter hides the rows (table mode)", async () => {
    window.localStorage.setItem("kladovaya-list-journal", JSON.stringify({ mode: "table", pageSize: 25 }));
    registerHandlers();
    renderJournal();
    await screen.findByRole("table");

    const rowCheckboxes = screen
      .getAllByRole("checkbox")
      .filter((node) => node.getAttribute("aria-label") !== "Выбрать все строки страницы");
    const firstRow = rowCheckboxes[0];
    if (firstRow === undefined) throw new Error("row checkbox not found");
    fireEvent.click(firstRow);
    expect(await screen.findByText(/Выбрана 1 строка/)).toBeInTheDocument();

    // «Тип» column filter (Excel AutoFilter, iteration #35) keeps only the
    // consume rows — the selected purchase row disappears, so the selection
    // resets instead of lingering invisibly.
    fireEvent.click(screen.getByRole("button", { name: "Тип — фильтр" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Покупка" }));
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryByText(/Выбран[ао] \d+/)).not.toBeInTheDocument();
    });
  });

  // ── iteration #39: store filter + the «Магазин» column ────────────────────

  function registerStoreHandlers(): void {
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_locations`, () =>
        HttpResponse.json([
          { id: 3, name: "Лента", description: null, row_created_timestamp: TS, active: 1 },
          { id: 4, name: "Пятёрочка", description: null, row_created_timestamp: TS, active: 1 },
        ]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/stock_log`, () =>
        HttpResponse.json([
          journalEntry({ id: 1, amount: 2, transaction_type: "purchase", shopping_location_id: 3 }),
          journalEntry({ id: 2, amount: 1, transaction_type: "purchase", shopping_location_id: 4 }),
          journalEntry({ id: 3, amount: 5, transaction_type: "purchase", shopping_location_id: null }),
          journalEntry({ id: 4, amount: 1, transaction_type: "consume", shopping_location_id: null }),
        ]),
      ),
    );
  }

  it("applies the store deep-link from the dashboard expenses widget (iteration #39)", async () => {
    registerHandlers();
    registerStoreHandlers();

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <TransactionsView onOpenProduct={() => undefined} initialStore={3} initialType="purchase" />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    // Type=purchase + store=3 keeps exactly ONE row: the Лента purchase.
    const checkboxes = await screen.findAllByRole("checkbox");
    expect(checkboxes).toHaveLength(1);
    // The card's meta line carries the store caption.
    expect(screen.getAllByText("Лента").length).toBeGreaterThan(0);
    // The store filter select is present and labelled.
    expect(screen.getByRole("combobox", { name: "Магазин" })).toBeInTheDocument();
  });

  it("shows the store column in table mode with Excel filter and sorting (iteration #39)", async () => {
    window.localStorage.setItem("kladovaya-list-journal", JSON.stringify({ mode: "table", pageSize: 25 }));
    registerHandlers();
    registerStoreHandlers();
    renderJournal();
    await screen.findByRole("table");

    const headers = screen.getAllByRole("columnheader").map((node) => node.textContent ?? "");
    expect(headers).toContain("Магазин");
    // Store cells resolve via the stores list; storeless rows show «—».
    expect(screen.getByText("Пятёрочка")).toBeInTheDocument();
    // The store column has the Excel AutoFilter funnel.
    expect(screen.getByRole("button", { name: "Магазин — фильтр" })).toBeInTheDocument();
  });
});
