import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { StockOverview } from "@/modules/stock/stock-overview";
import { registerDefaultHandlers, server, stockFixture } from "../msw-server";

const ORIGIN = "http://localhost:3000";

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
      http.get(`${ORIGIN}/api/grocy/stock`, () =>
        HttpResponse.json([
          stockFixture[0],
          {
            ...stockFixture[0],
            product_id: 2,
            amount: 1,
            value: 1.5,
            best_before_date: "2026-11-20",
            product: { ...stockFixture[0].product, id: 2, name: "Milk", location_id: 2 },
          },
        ]),
      ),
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

    // Due column: the values are display-ready («15 апр.», not ISO
    // 2027-04-15) — the popup search narrows the list by the formatted
    // text; keeping only Milk's due date hides Cookies.
    fireEvent.click(screen.getByRole("button", { name: "Срок — фильтр" }));
    const dueSearch = screen.getByRole("searchbox", { name: "Срок — Поиск по значениям" });
    fireEvent.change(dueSearch, { target: { value: "2027" } });
    expect(screen.getByText("Ничего не найдено")).toBeInTheDocument();
    fireEvent.change(dueSearch, { target: { value: "апр" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "15 апр." }));
    fireEvent.click(screen.getByRole("button", { name: "ОК" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Cookies")).toHaveLength(0);
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
    });

    // An empty selection cannot be applied (ОК disabled, like Excel);
    // «Отмена» closes the popup keeping the current filter intact.
    fireEvent.click(screen.getByRole("button", { name: "Срок — фильтр" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "20 нояб." }));
    expect(screen.getByRole("button", { name: "ОК" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Отмена" }));
    await waitFor(() => {
      expect(screen.queryAllByText("Milk").length).toBeGreaterThan(0);
      expect(screen.queryAllByText("Cookies")).toHaveLength(0);
    });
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
});
