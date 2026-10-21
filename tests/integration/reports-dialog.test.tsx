import { http, HttpResponse } from "msw";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ReportsDialog } from "@/modules/reports/reports-dialog";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-21 12:00:00";

/** Reports dialog (iteration #23): dataset picker + XLSX/print affordances. */

function renderReports() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <ReportsDialog onClose={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function registerDataHandlers(): void {
  registerDefaultHandlers();
  server.use(
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json([
        { id: 1, username: "Demo User", first_name: null, last_name: null, display_name: "Demo User", picture_file_name: null, row_created_timestamp: TS },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/user/settings`, () => HttpResponse.json({})),
    http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
      HttpResponse.json([
        { id: 1, name: "ADMIN", parent: null },
        ...["STOCK", "SHOPPINGLIST", "RECIPES", "MASTER_DATA_EDIT", "CALENDAR", "CHORES", "TASKS"].map((name, index) => ({ id: index + 2, name, parent: 1 })),
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () => HttpResponse.json([{ permission_id: 1, user_id: 1 }])),
    http.get(`${ORIGIN}/api/grocy/stock`, () =>
      HttpResponse.json([
        {
          product_id: 1,
          amount: 2,
          amount_aggregated: 2,
          amount_opened: 0,
          amount_opened_aggregated: 0,
          best_before_date: "2026-11-01",
          due_type: 1,
          is_aggregated_amount: 0,
          value: 178,
          product: {
            id: 1, name: "Молоко", description: null, row_created_timestamp: TS, location_id: 1, product_group_id: null,
            qu_id_stock: 1, qu_id_purchase: 1, qu_factor_purchase_to_stock: 1, min_stock_amount: 0,
            default_best_before_days: 0, default_consume_location_id: null, picture_file_name: null,
            enable_tare_weight_handling: false, tare_weight: 0, not_check_stock_fulfillment_for_recipes: false,
            calories: null, accumulate_sub_amount_min_stock: 0, allow_partial_units_in_stock: false,
          } as Record<string, unknown>,
        },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([{ id: 1, name: "Покупки", row_created_timestamp: TS }])),
    http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json([])),
    // The demo stand's journal outage (gotchas №38): an empty HTML page on
    // the journal endpoint — must surface as a server error, not a crash.
    http.get(`${ORIGIN}/api/grocy/objects/stock_log`, () => new HttpResponse("", { headers: { "content-type": "text/html; charset=UTF-8" } })),
  );
}

describe("ReportsDialog", () => {
  it("lists the permission-gated datasets and both export affordances", async () => {
    registerDataHandlers();
    renderReports();
    expect(screen.getByRole("dialog", { name: "Отчёты" })).toBeInTheDocument();
    // The permission scope resolves async — the options appear once it lands.
    expect(await screen.findByRole("radio", { name: /^Склад/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Журнал операций" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Покупки" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Свои разделы" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Скачать XLSX" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Печать / PDF" })).toBeInTheDocument();
  });

  it("notes the journal dataset when the stand's /stock_log is broken", async () => {
    registerDataHandlers();
    renderReports();
    await screen.findByRole("radio", { name: /^Склад/ });
    // Switch to the journal dataset — the hint only belongs to it.
    fireEvent.click(screen.getByRole("radio", { name: "Журнал операций" }));
    // The journal endpoint answers with an empty HTML page — the hint
    // appears once the (failing) query settles; the other datasets stay fine.
    expect(await screen.findByText(/Журнал пока пуст или стенд недоступен/i)).toBeInTheDocument();
  });
});
