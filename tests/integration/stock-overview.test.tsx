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
});
