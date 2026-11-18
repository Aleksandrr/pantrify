import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { StockOverview } from "@/modules/stock/stock-overview";
import { registerDefaultHandlers, server, stockFixture } from "../msw-server";

const ORIGIN = "http://localhost:3000";

// Freeze the clock on the fixture-authorship date (the #51 calendar precedent,
// applied here in #70): the date-filter fixtures (Milk due 2026-11-20, Cookies
// 2027-04-15) must stay at fixed distances — the «7 дней» week preset is
// [today, today+6], so on real 2026-11-14+ the Milk row drifted INTO the week
// window and broke the both-hidden assertion. Only Date is faked; timers live.
vi.setSystemTime(new Date(2026, 9, 15, 12, 0, 0));

function renderOverview() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <StockOverview onOpenProduct={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("StockOverview (integration, MSW)", () => {
  it("renders the summary and the product table from mocked Grocy data", async () => {
    registerDefaultHandlers(ORIGIN);
    renderOverview();

    expect(await screen.findByRole("table")).toBeInTheDocument();
    // Desktop table and mobile cards both render in the DOM (CSS-hidden per breakpoint).
    expect(await screen.findAllByText("Cookies")).not.toHaveLength(0);
    expect(screen.getAllByText("12").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Piece").length).toBeGreaterThan(0);
    // Iteration #13: the stat row is gone; the counts live in filter chips.
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Все/i })).toBeInTheDocument();
    });
  });

  it("filters rows through the Excel-style column popups (iteration #35)", async () => {
    registerDefaultHandlers(ORIGIN);
    // A second row so the popups have a real choice of values — the Excel
    // AutoFilter lists the values that occur in the column.
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => {
        const base = stockFixture[0];
        if (base === undefined) throw new Error("stock fixture missing");
        return HttpResponse.json([
          base,
          {
            ...base,
            product_id: 2,
            amount: 1,
            value: 1.5,
            best_before_date: "2026-11-20",
            product: { ...base.product, id: 2, name: "Milk", location_id: 2 },
          },
        ]);
      }),
    );
    renderOverview();
    expect(await screen.findAllByText("Cookies")).not.toHaveLength(0);
    expect(screen.getAllByText("Milk").length).toBeGreaterThan(0);

    // Location column: keep only the row's own location — Cookies survives, Milk hides.
    fireEvent.click(screen.getByRole("button", { name: "Место — фильтр" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Fridge" }));
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Milk")).toHaveLength(0);
    });

    // Keeping only the other location hides Cookies (empty state, not a crash).
    // The popup reopens with the CURRENT selection — swap the checkboxes.
    fireEvent.click(screen.getByRole("button", { name: "Место — фильтр" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Fridge" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Candy cupboard" }));
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies")).toHaveLength(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });

    // «Сбросить» restores the unfiltered view.
    fireEvent.click(screen.getByRole("button", { name: "Место — фильтр" }));
    fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });

    // Due column (iteration #36 — DATE mode): presets + От/До inputs. An
    // exact day keeps only the row expiring that day; the other hides.
    fireEvent.click(screen.getByRole("button", { name: "Срок — фильтр" }));
    expect(screen.getByRole("button", { name: "Просрочено" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "30 дней" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Срок — От"), { target: { value: "2026-11-20" } });
    fireEvent.change(screen.getByLabelText("Срок — До"), { target: { value: "2026-11-20" } });
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies")).toHaveLength(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });

    // A week range keeps neither of the two far-future due dates.
    fireEvent.click(screen.getByRole("button", { name: "Срок — фильтр" }));
    fireEvent.click(screen.getByRole("button", { name: "7 дней" }));
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies")).toHaveLength(0);
      expect(screen.queryAllByText("Milk")).toHaveLength(0);
    });

    // «Сбросить» clears the date filter.
    fireEvent.click(screen.getByRole("button", { name: "Срок — фильтр" }));
    fireEvent.click(screen.getByRole("button", { name: "Сбросить" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });

    // An empty draft cannot be applied (ОК disabled, like Excel);
    // «Отмена» closes the popup keeping the current filter intact.
    fireEvent.click(screen.getByRole("button", { name: "Место — фильтр" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Fridge" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Candy cupboard" }));
    expect(screen.getByRole("button", { name: "ОК" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });
  });

  it("sorts the table by clicking the column headers (iteration #37)", async () => {
    window.localStorage.clear();
    registerDefaultHandlers(ORIGIN);
    // Three rows whose name/amount orders all differ: the three states of
    // the header cycle (asc/desc/reset) are distinguishable.
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => {
        const base = stockFixture[0];
        if (base === undefined) throw new Error("stock fixture missing");
        return HttpResponse.json([
          {
            ...base,
            product_id: 2,
            amount: 1,
            value: 1.5,
            best_before_date: "2026-11-20",
            product: { ...base.product, id: 2, name: "Milk", location_id: 2 },
          },
          base, // Cookies: amount 12, value 7.68
          {
            ...base,
            product_id: 3,
            amount: 5,
            value: 3,
            best_before_date: "2027-01-01",
            product: { ...base.product, id: 3, name: "Bread", location_id: 4 },
          },
        ]);
      }),
    );
    renderOverview();
    await screen.findAllByText("Cookies");

    const order = (): string[] =>
      screen
        .getAllByRole("row")
        .filter((row) => /Cookies|Milk|Bread/.test(row.textContent ?? ""))
        .map((row) =>
          (row.textContent ?? "").includes("Cookies") ? "Cookies" : (row.textContent ?? "").includes("Milk") ? "Milk" : "Bread",
        );

    // Base order: by product name.
    expect(order()).toEqual(["Bread", "Cookies", "Milk"]);

    // Click 1 — ascending by amount (1 / 5 / 12).
    fireEvent.click(screen.getByRole("button", { name: "Остаток — сортировать" }));
    await waitFor(() => expect(order()).toEqual(["Milk", "Bread", "Cookies"]));
    expect(screen.getByRole("columnheader", { name: /Остаток/ })).toHaveAttribute("aria-sort", "ascending");

    // Click 2 — descending.
    fireEvent.click(screen.getByRole("button", { name: "Остаток — по возрастанию" }));
    await waitFor(() => expect(order()).toEqual(["Cookies", "Bread", "Milk"]));
    expect(screen.getByRole("columnheader", { name: /Остаток/ })).toHaveAttribute("aria-sort", "descending");

    // Click 3 — reset to the list's own order (by product).
    fireEvent.click(screen.getByRole("button", { name: "Остаток — по убыванию" }));
    await waitFor(() => expect(order()).toEqual(["Bread", "Cookies", "Milk"]));
    expect(screen.getByRole("columnheader", { name: /Остаток/ })).toHaveAttribute("aria-sort", "none");

    // Another column starts its own cycle: «Цена» (the stock value) sorts
    // numerically.
    fireEvent.click(screen.getByRole("button", { name: "Цена — сортировать" }));
    await waitFor(() => expect(order()).toEqual(["Milk", "Bread", "Cookies"]));
    expect(screen.getByRole("columnheader", { name: /Цена/ })).toHaveAttribute("aria-sort", "ascending");
  });

  it("renders an error alert with a retry action when the API fails", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () =>
        HttpResponse.json({ error: { code: "no_connection", message: "Grocy connection is not configured" } }, { status: 503 }),
      ),
    );
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () => HttpResponse.error()),
    );
    renderOverview();

    expect(await screen.findByText(/Не удалось связаться с сервером Grocy|Grocy connection/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });

  it("restocks through the «Пополнить склад» picker: pick stages inline, «Подробнее…» chains into purchase, typing offers create (iterations #38/#48)", async () => {
    registerDefaultHandlers(ORIGIN);
    const stockProductFixture = {
      product: stockFixture[0]?.product,
      product_barcodes: [],
      last_purchased: null,
      last_used: null,
      next_due_date: null,
      last_price: 2.5,
      oldest_price: null,
      avg_price: null,
      current_price: null,
      last_shopping_location_id: null,
      default_shopping_location_id: null,
      quantity_unit_stock: {},
      quantity_unit_price: null,
      default_quantity_unit_purchase: {},
      default_quantity_unit_consume: null,
      qu_conversion_factor_purchase_to_stock: 1,
      qu_conversion_factor_price_to_stock: 1,
      location: null,
      default_consume_location: null,
      average_shelf_life_days: 0,
      spoil_rate_percent: 0,
      is_aggregated_amount: 0,
      has_childs: false,
      stock_amount: 12,
      stock_amount_aggregated: 12,
      stock_amount_opened: 0,
      stock_amount_opened_aggregated: 0,
      stock_value: 30,
    };
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([stockFixture[0]?.product])),
      http.get(`${ORIGIN}/api/grocy/stock/products/1`, () => HttpResponse.json(stockProductFixture)),
    );
    renderOverview();
    await screen.findAllByText("Cookies");

    // The toolbar button opens the picker dialog.
    fireEvent.click(screen.getByRole("button", { name: "Пополнить склад" }));
    expect(await screen.findByRole("heading", { name: "Пополнить склад" })).toBeInTheDocument();

    // A typed name with no matches offers the inline create entry (the same
    // chain the search field had — now reachable from the button too).
    // The picker's input AND its listbox both carry the «Продукт» label —
    // the textbox role disambiguates.
    const pickerInput = await screen.findByRole("textbox", { name: "Продукт" });
    fireEvent.change(pickerInput, { target: { value: "Квас" } });
    expect(screen.getByRole("button", { name: "Создать продукт «Квас»" })).toBeInTheDocument();

    // Iteration #48: picking an existing product STAGES it — the inline
    // amount panel appears instead of jumping straight into the purchase
    // dialog. The create entry disappears while a product is staged.
    fireEvent.change(pickerInput, { target: { value: "Cook" } });
    fireEvent.click(screen.getByRole("option", { name: "Cookies" }));
    const amount = await screen.findByRole("spinbutton", { name: "Количество" });
    expect(amount).toHaveValue(1);
    expect(screen.getByRole("button", { name: "Добавить" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Создать продукт/ })).not.toBeInTheDocument();

    // «Подробнее…» keeps the iteration #38 chain: the full purchase dialog.
    fireEvent.click(screen.getByRole("button", { name: "Подробнее…" }));
    expect(await screen.findByRole("heading", { name: "Пополнить — Cookies" })).toBeInTheDocument();
    expect(screen.getByLabelText("Количество")).toBeInTheDocument();
  });

  it("quick-restocks inline: «Добавить» posts the typed amount straight away (iteration #48)", async () => {
    registerDefaultHandlers(ORIGIN);
    const stockProductFixture = {
      product: stockFixture[0]?.product,
      product_barcodes: [],
      last_purchased: null,
      last_used: null,
      next_due_date: null,
      last_price: 2.5,
      oldest_price: null,
      avg_price: null,
      current_price: null,
      last_shopping_location_id: null,
      default_shopping_location_id: null,
      quantity_unit_stock: {},
      quantity_unit_price: null,
      default_quantity_unit_purchase: {},
      default_quantity_unit_consume: null,
      qu_conversion_factor_purchase_to_stock: 1,
      qu_conversion_factor_price_to_stock: 1,
      location: null,
      default_consume_location: null,
      average_shelf_life_days: 0,
      spoil_rate_percent: 0,
      is_aggregated_amount: 0,
      has_childs: false,
      stock_amount: 12,
      stock_amount_aggregated: 12,
      stock_amount_opened: 0,
      stock_amount_opened_aggregated: 0,
      stock_value: 30,
    };
    let addBody: unknown = null;
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([stockFixture[0]?.product])),
      http.get(`${ORIGIN}/api/grocy/stock/products/1`, () => HttpResponse.json(stockProductFixture)),
      http.post(`${ORIGIN}/api/grocy/stock/products/1/add`, async ({ request }) => {
        addBody = await request.json();
        return HttpResponse.json([
          {
            id: 1,
            product_id: 1,
            amount: 3,
            best_before_date: "2027-04-15",
            purchased_date: null,
            used_date: null,
            spoiled: 0,
            stock_id: null,
            transaction_type: "purchase",
            price: null,
            undone: 0,
            undone_timestamp: null,
            opened_date: null,
            location_id: null,
            recipe_id: null,
            correlation_id: null,
            transaction_id: "trx-48",
            stock_row_id: null,
            shopping_location_id: null,
            user_id: null,
            row_created_timestamp: "2026-10-27 12:00:00",
            note: null,
          },
        ]);
      }),
    );
    renderOverview();
    await screen.findAllByText("Cookies");

    fireEvent.click(screen.getByRole("button", { name: "Пополнить склад" }));
    const pickerInput = await screen.findByRole("textbox", { name: "Продукт" });
    fireEvent.change(pickerInput, { target: { value: "Cook" } });
    fireEvent.click(screen.getByRole("option", { name: "Cookies" }));

    // Type the new amount inline and add — no purchase dialog on the way.
    const amount = await screen.findByRole("spinbutton", { name: "Количество" });
    fireEvent.change(amount, { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Добавить" }));

    await waitFor(() => expect(addBody).toEqual({ amount: 3 }));
    // The dialog closes on success — the product landed in the table.
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "Пополнить склад" })).not.toBeInTheDocument(),
    );
    // «Подробнее…» never opened the full purchase form.
    expect(screen.queryByRole("heading", { name: "Пополнить — Cookies" })).not.toBeInTheDocument();
  });

  it("batch QR labels for the selected products — shelf stickers from the stock table (iteration #50)", async () => {
    registerDefaultHandlers(ORIGIN);
    // A second product so the sheet tiles more than one label.
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => {
        const base = stockFixture[0];
        if (base === undefined) throw new Error("stock fixture missing");
        return HttpResponse.json([
          base,
          {
            ...base,
            product_id: 2,
            amount: 1,
            value: 1.5,
            best_before_date: "2026-11-20",
            product: { ...base.product, id: 2, name: "Milk", location_id: 2 },
          },
        ]);
      }),
    );
    renderOverview();
    await screen.findAllByText("Cookies");

    // The stock table (default mode) carries row checkboxes labelled by name.
    fireEvent.click(screen.getByRole("checkbox", { name: "Cookies" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Milk" }));
    fireEvent.click(screen.getByRole("button", { name: "QR-коды" }));

    expect(await screen.findByRole("heading", { name: "QR-этикетки · 2" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cookies · Склад" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Milk · Склад" })).toBeInTheDocument();
    // No PUBLIC_APP_URL in the test harness → the in-app-only hint.
    expect(screen.getByText("Наведите камеру сканера на код — запись откроется в приложении")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Печать" })).toBeInTheDocument();
  });
});
