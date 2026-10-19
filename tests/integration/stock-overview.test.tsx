import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { StockOverview } from "@/modules/stock/stock-overview";
import { registerDefaultHandlers, server } from "../msw-server";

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
