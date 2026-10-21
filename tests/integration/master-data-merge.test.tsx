import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { MasterDataView } from "@/modules/master-data/master-data-view";
import { registerDefaultHandlers, server } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-21 12:00:00";

/** Product merge & copy (iteration #25): STOCK_EDIT-gated row actions,
 *  server-side copy opens the edit form, merge fires the paired POST. */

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

const calls: string[] = [];

function registerHandlers(options: { admin: boolean }): void {
  registerDefaultHandlers(ORIGIN);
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
        { id: 2, name: "STOCK", parent: 1 },
        { id: 3, name: "STOCK_EDIT", parent: 2 },
        { id: 4, name: "TASKS", parent: 1 },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () =>
      // admin=true → the whole tree; otherwise TASKS — which does NOT imply
      // STOCK_EDIT (having the STOCK parent would, per the hierarchy rules).
      HttpResponse.json(options.admin ? [{ permission_id: 1, user_id: 1 }] : [{ permission_id: 4, user_id: 1 }]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/products`, () =>
      HttpResponse.json([productFixture(1, "Молоко"), productFixture(2, "Кефир")]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/quantity_unit_conversions`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/products/3`, () => HttpResponse.json(productFixture(3, "Молоко"))),
    http.post(`${ORIGIN}/api/grocy/stock/products/1/copy`, () => {
      calls.push("copy:1");
      // The live API returns the created id as a STRING (gotchas №40) — the
      // fixture mirrors reality, exercising the coerce.
      return HttpResponse.json({ created_object_id: "3" });
    }),
    http.post(`${ORIGIN}/api/grocy/stock/products/2/merge/1`, () => {
      calls.push("merge:2<-1");
      return new HttpResponse(null, { status: 204 });
    }),
  );
}

function renderMasterData() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <MasterDataView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("MasterDataView — product merge & copy (iteration #25)", () => {
  beforeEach(() => {
    calls.length = 0;
    window.localStorage.clear();
  });

  it("copies the product server-side and opens the edit form for the copy", async () => {
    registerHandlers({ admin: true });
    renderMasterData();

    expect(await screen.findByText("Молоко")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Копировать — Молоко" }));

    // POST copy → GET the created row → the form opens pre-filled with it.
    expect(await screen.findByRole("dialog", { name: "Изменить · Товары" })).toBeInTheDocument();
    await waitFor(() => {
      expect(calls).toEqual(["copy:1"]);
    });
    expect(screen.getByDisplayValue("Молоко")).toBeInTheDocument();
  });

  it("merges into the picked product via the paired POST", async () => {
    registerHandlers({ admin: true });
    renderMasterData();
    await screen.findByText("Молоко");

    fireEvent.click(screen.getByRole("button", { name: "Объединить — Молоко" }));
    const dialog = await screen.findByRole("dialog", { name: "Объединить товар" });
    expect(dialog).toBeInTheDocument();
    // The absorbed product is NOT a candidate; the other one is.
    expect(screen.getByRole("radio", { name: "Кефир" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Молоко" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: "Кефир" }));
    fireEvent.click(screen.getByRole("button", { name: "Объединить" }));
    await waitFor(() => {
      expect(calls).toEqual(["merge:2<-1"]);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Объединить товар" })).not.toBeInTheDocument();
    });
  });

  it("hides both actions without STOCK_EDIT", async () => {
    registerHandlers({ admin: false });
    renderMasterData();
    await screen.findByText("Молоко");

    // The scope resolves async; while it loads `can` fails open, so the
    // buttons must disappear once the TASKS-only grants land.
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Копировать — Молоко" })).not.toBeInTheDocument();
    });
    expect(screen.queryByRole("button", { name: "Объединить — Молоко" })).not.toBeInTheDocument();
    // The plain edit action stays available (it is not permission-gated).
    expect(screen.getByRole("button", { name: "Изменить — Молоко" })).toBeInTheDocument();
  });
});
