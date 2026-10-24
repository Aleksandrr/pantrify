import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ProductDetail } from "@/modules/stock/product-detail";
import { registerDefaultHandlers, server } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-21 12:00:00";

/** Price history (iteration #25 → tab since #36): purchases over time on
 *  a dedicated tab of the product card, newest first. */

function productObject(id: number, name: string): Record<string, unknown> {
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

function registerHandlers(priceHistory: Record<string, unknown>[] | null): void {
  registerDefaultHandlers(ORIGIN);
  const product = productObject(1, "Молоко");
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
    http.get(`${ORIGIN}/api/grocy/objects/products/1`, () => HttpResponse.json(product)),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/stock/products/1`, () =>
      HttpResponse.json({
        product,
        product_barcodes: [],
        last_purchased: null,
        last_used: null,
        next_due_date: null,
        last_price: 89.9,
        oldest_price: 0.64,
        avg_price: 45.27,
        current_price: null,
        last_shopping_location_id: null,
        default_shopping_location_id: null,
        quantity_unit_stock: { id: 3, name: "Piece", name_plural: "Pieces" },
        quantity_unit_price: null,
        default_quantity_unit_purchase: { id: 3, name: "Piece" },
        default_quantity_unit_consume: null,
        qu_conversion_factor_purchase_to_stock: 1,
        qu_conversion_factor_price_to_stock: 1,
        location: null,
        default_consume_location: null,
        average_shelf_life_days: -1,
        spoil_rate_percent: 0,
        is_aggregated_amount: 0,
        has_childs: false,
        stock_amount: 2,
        stock_amount_aggregated: 2,
        stock_amount_opened: 0,
        stock_amount_opened_aggregated: 0,
        stock_value: 179.8,
      }),
    ),
    http.get(`${ORIGIN}/api/grocy/stock/products/1/entries`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/stock/products/1/price-history`, () =>
      HttpResponse.json(
        priceHistory ?? [
          {
            date: "2026-10-16",
            price: 0.64,
            shopping_location: {
              id: 1,
              name: "ДемоМаркет",
              description: null,
              row_created_timestamp: TS,
              active: 1,
            },
          },
          { date: "2026-10-21", price: 85.5, shopping_location: null },
        ],
      ),
    ),
  );
}

function renderDetail() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <ProductDetail productId={1} onBack={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ProductDetail — price history tab (iteration #36)", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders the history newest first with prices and the store", async () => {
    registerHandlers(null);
    renderDetail();

    // The tab strip is there; the history lives one click away.
    expect(await screen.findByRole("tab", { name: "История цен" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "История цен" }));
    expect(await screen.findByText("85,50 $")).toBeInTheDocument();
    // Newest first: 21 окт. (85.50) above 16 окт. (0.64, ДемоМаркет).
    const dates = await screen.findAllByText(/окт\./);
    expect(dates.map((node) => node.textContent)).toEqual(["21 окт.", "16 окт."]);
    // USD prices formatted for the ru locale (85.5 differs from the card's
    // last_price 89.9, so the values are unique to this section).
    expect(screen.getByText("0,64 $")).toBeInTheDocument();
    expect(screen.getByText("ДемоМаркет")).toBeInTheDocument();
    // The no-store row renders the dash placeholder.
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("keeps the tab with an empty-state message when the history is empty", async () => {
    registerHandlers([]);
    renderDetail();

    expect(await screen.findByText("Молоко")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "История цен" }));
    expect(await screen.findByText(/Пока нет покупок с ценой/)).toBeInTheDocument();
  });
});
