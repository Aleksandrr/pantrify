import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ImportProductsDialog } from "@/modules/master-data/import-products-dialog";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

/** Product import from CSV (iteration #24): the dialog feeds a .csv file into
 *  the same pipeline as XLSX — header mapping, duplicate detection, mass
 *  creation through POST /objects/products. */

const units = [{ id: 3, name: "Штука", description: null, name_plural: "Штуки", plural_forms: null, row_created_timestamp: "2026-10-21 00:00:00", active: true }];
const locations = [{ id: 4, name: "Кладовая", description: null, row_created_timestamp: "2026-10-21 00:00:00", is_freezer: false, active: true }];
const groups = [{ id: 1, name: "Молочное", description: null, row_created_timestamp: "2026-10-21 00:00:00", active: true }];
const products = [
  {
    id: 1,
    name: "Кефир",
    description: null,
    product_group_id: 1,
    active: true,
    location_id: 4,
    shopping_location_id: null,
    qu_id_purchase: 3,
    qu_id_stock: 3,
    qu_id_consume: 3,
    qu_id_price: 3,
    min_stock_amount: 0,
    default_best_before_days: 0,
    default_best_before_days_after_open: 0,
    default_best_before_days_after_freezing: 0,
    default_best_before_days_after_thawing: 0,
    picture_file_name: null,
    enable_tare_weight_handling: false,
    tare_weight: 0,
    not_check_stock_fulfillment_for_recipes: false,
    parent_product_id: null,
    calories: 0,
    cumulate_min_stock_amount_of_sub_products: false,
    due_type: 1 as const,
    quick_consume_amount: 1,
    quick_open_amount: 1,
    hide_on_stock_overview: false,
    default_stock_label_type: 0,
    should_not_be_frozen: false,
    treat_opened_as_out_of_stock: false,
    no_own_stock: false,
    default_consume_location_id: null,
    move_on_open: false,
    auto_reprint_stock_label: false,
    disable_open: false,
    default_purchase_price_type: 0,
    row_created_timestamp: "2026-10-21 00:00:00",
    userfields: null,
  },
];

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <ImportProductsDialog products={products} units={units} locations={locations} groups={groups} onClose={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return view;
}

function pickCsv(text: string): void {
  const input = document.querySelector('input[type="file"]');
  expect(input).not.toBeNull();
  fireEvent.change(input as HTMLInputElement, {
    target: { files: [new File([new TextEncoder().encode(text)], "products.csv", { type: "text/csv" })] },
  });
}

describe("ImportProductsDialog CSV (integration, MSW)", () => {
  it("previews a semicolon CSV, marks duplicates and creates the new products", async () => {
    const created: unknown[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/products`, async ({ request }) => {
        created.push(await request.json());
        return HttpResponse.json({ created_object_id: String(created.length + 100) });
      }),
    );
    renderDialog();

    pickCsv("Название;Единица;Место;Группа;Мин. запас;Цена\nКефир;Штука;Кладовая;Молочное;1;99\nМолоко;Штука;Кладовая;Молочное;2;89.9\n");

    // Preview: one duplicate (Кефир exists), one new (Молоко).
    expect(await screen.findByText("Молоко")).toBeInTheDocument();
    expect(screen.getByText("Кефир")).toBeInTheDocument();
    expect(screen.getByRole("status").textContent).toContain("Строк: 2");
    expect(screen.getByRole("status").textContent).toContain("новых: 1");
    expect(screen.getByRole("status").textContent).toContain("дублей: 1");

    // Create: only the new row is posted, with the mapped fields.
    await fireEvent.click(screen.getByRole("button", { name: "Создать 1 товар" }));
    await waitFor(() => {
      expect(screen.getByText("Создано: 1, пропущено: 1")).toBeInTheDocument();
    });
    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      name: "Молоко",
      qu_id_stock: 3,
      qu_id_purchase: 3,
      min_stock_amount: 2,
      location_id: 4,
      product_group_id: 1,
    });
  });

  it("reports an empty file instead of crashing", async () => {
    renderDialog();
    pickCsv("");
    expect(await screen.findByText("В файле нет строк с названиями товаров")).toBeInTheDocument();
  });
});
