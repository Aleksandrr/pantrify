import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { DashboardView } from "@/modules/dashboard/dashboard-view";
import { overrideQueueStore, createMemoryQueueStore } from "@/modules/offline/queue-storage";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

beforeEach(() => {
  overrideQueueStore(createMemoryQueueStore());
  window.localStorage.clear();
});

function renderView(onNavigate: (target: unknown) => void = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <DashboardView onNavigate={onNavigate as never} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

/** The household permission gate reads hierarchy/permissions — full allow. */
function allowAll(): void {
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
      HttpResponse.json([
        { id: 1, name: "ADMIN", parent_id: null },
        { id: 2, name: "STOCK", parent_id: 1 },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () => HttpResponse.json([{ id: 1, name: "ADMIN", parent_id: null }])),
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json({ id: 1, username: "demo", first_name: null, last_name: null, display_name: null, picture_file_name: null })),
    http.get(`${ORIGIN}/api/grocy/system/info`, () => HttpResponse.json({ grocy_version: { Version: "4.7.1" }, currency: "RUB" })),
    http.get(`${ORIGIN}/api/grocy/user/settings`, () => HttpResponse.json({})),
  );
}

describe("DashboardView (integration, MSW)", () => {
  it("renders the widget grid with two strict sizes and clickable indicators", async () => {
    allowAll();
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () =>
        HttpResponse.json({ due_products: [], overdue_products: [], expired_products: [], missing_products: [] }),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/tasks`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
    );

    renderView();

    // Small widgets render with their numbers.
    expect(await screen.findByText("Стоимость склада")).toBeInTheDocument();
    expect(screen.getByText("Товаров на складе")).toBeInTheDocument();
    expect(screen.getByText("Позиций к покупке")).toBeInTheDocument();

    // Wide widgets render.
    expect(screen.getByText("Списки покупок")).toBeInTheDocument();
    expect(screen.getByText("Сегодня")).toBeInTheDocument();
    expect(screen.getByText("План питания сегодня")).toBeInTheDocument();
  });

  it("navigates stock indicators with the status filter deep-link", async () => {
    allowAll();
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () =>
        HttpResponse.json({
          due_products: [{ id: 1, product_id: 9, amount: 1, best_before_date: "2026-10-22", product: null }],
          overdue_products: [],
          expired_products: [],
          missing_products: [],
        }),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/tasks`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
    );

    const onNavigate = vi.fn();
    renderView(onNavigate);

    const widget = await screen.findByRole("button", { name: "Скоро истекает" });
    fireEvent.click(widget);

    await waitFor(() =>
      expect(onNavigate).toHaveBeenCalledWith({ kind: "stockStatus", status: "due_soon" }),
    );
  });

  it("the settings dialog hides a widget and stores it locally", async () => {
    allowAll();
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () =>
        HttpResponse.json({ due_products: [], overdue_products: [], expired_products: [], missing_products: [] }),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/tasks`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
    );

    renderView();
    expect(await screen.findByText("Стоимость склада")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Виджеты" }));
    expect(await screen.findByRole("heading", { name: "Настройки виджетов" })).toBeInTheDocument();

    // Untick the "Стоимость склада" widget.
    fireEvent.click(screen.getByRole("checkbox", { name: "Стоимость склада" }));
    fireEvent.click(screen.getByRole("button", { name: "Готово" }));

    await waitFor(() => expect(screen.queryByText("Стоимость склада")).not.toBeInTheDocument());
    expect(window.localStorage.getItem("kladovaya-dashboard")).toContain("stockValue");
  });

  it("renders the expenses widget as an SVG line chart with a hover tooltip (iteration #38)", async () => {
    allowAll();
    // Purchases land in the CURRENT ISO week → the last point of the 8-bucket series.
    const iso = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const today = iso(new Date());
    const purchase = (id: number, price: number, amount: number): Record<string, unknown> => ({
      id,
      product_id: 1,
      amount,
      best_before_date: null,
      purchased_date: today,
      used_date: null,
      spoiled: 0,
      stock_id: null,
      transaction_type: "purchase",
      price,
      undone: 0,
      undone_timestamp: null,
      opened_date: null,
      location_id: null,
      recipe_id: null,
      correlation_id: null,
      transaction_id: null,
      stock_row_id: null,
      shopping_location_id: null,
      user_id: null,
      row_created_timestamp: `${today} 10:00:00`,
      note: null,
    });
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () =>
        HttpResponse.json({ due_products: [], overdue_products: [], expired_products: [], missing_products: [] }),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/tasks`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/stock_log`, () =>
        HttpResponse.json([purchase(1, 2.5, 3), purchase(2, 1.25, 2)]),
      ),
    );

    renderView();

    // The widget is a real SVG image with the chart's aria summary.
    const chart = await screen.findByRole("img", { name: /Расходы на покупки/ });
    expect(chart.tagName).toBe("svg");
    // A line is drawn (stroke path) across the 8 weekly buckets.
    const line = chart.querySelector("path[fill='none']");
    expect(line).not.toBeNull();
    expect((line?.getAttribute("d") ?? "").startsWith("M")).toBe(true);
    // Hovering the last point shows the week's total and its date range.
    // The header's total span shows the same sum, and since iteration #39 the
    // storeless breakdown row («—») displays it too — hence the count check.
    const circles = chart.querySelectorAll("circle");
    expect(circles.length).toBe(8);
    fireEvent.mouseOver(circles[circles.length - 1] as SVGCircleElement);
    await waitFor(() => expect(screen.getAllByText("10,00 $").length).toBe(3));
    expect(screen.getByText(/Неделя:/)).toBeInTheDocument();
  });

  it("expenses widget: store chips scope the chart, breakdown rows open the store's purchases (iteration #39)", async () => {
    allowAll();
    const iso = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    const today = iso(new Date());
    const purchase = (id: number, price: number, amount: number, store: number | null): Record<string, unknown> => ({
      id,
      product_id: 1,
      amount,
      best_before_date: null,
      purchased_date: today,
      used_date: null,
      spoiled: 0,
      stock_id: null,
      transaction_type: "purchase",
      price,
      undone: 0,
      undone_timestamp: null,
      opened_date: null,
      location_id: null,
      recipe_id: null,
      correlation_id: null,
      transaction_id: null,
      stock_row_id: null,
      shopping_location_id: store,
      user_id: null,
      row_created_timestamp: `${today} 10:00:00`,
      note: null,
    });
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/stock/volatile`, () =>
        HttpResponse.json({ due_products: [], overdue_products: [], expired_products: [], missing_products: [] }),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/chores`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/tasks`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/batteries`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/equipment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_locations`, () =>
        HttpResponse.json([
          { id: 3, name: "Лента", description: null, row_created_timestamp: "2026-01-01 00:00:00", active: 1 },
          { id: 4, name: "Пятёрочка", description: null, row_created_timestamp: "2026-01-01 00:00:00", active: 1 },
        ]),
      ),
      // Лента 10, Пятёрочка 40, без магазина 5 → итог 55.
      http.get(`${ORIGIN}/api/grocy/objects/stock_log`, () =>
        HttpResponse.json([purchase(1, 10, 1, 3), purchase(2, 20, 2, 4), purchase(3, 5, 1, null)]),
      ),
    );

    const onNavigate = vi.fn();
    renderView(onNavigate);

    // Store chips appear (scope selector) with «Все» active by default.
    expect(await screen.findByRole("button", { name: "Все" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Лента" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Пятёрочка" })).toBeInTheDocument();

    // The full-scope total (Лента 10 + Пятёрочка 40 + без магазина 5 = 55).
    expect(await screen.findByText("55,00 $")).toBeInTheDocument();

    // A breakdown row click opens the store's purchases journal (deep-link).
    // (Regex names: formatPrice glues the currency with U+00A0, which RTL's
    // aria-label matching does not normalize.)
    fireEvent.click(screen.getByRole("button", { name: /^Лента: 10,00.\$ — открыть покупки$/ }));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith({ kind: "historyStore", store: 3 }));
    fireEvent.click(screen.getByRole("button", { name: /^—: 5,00.\$ — открыть покупки$/ }));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith({ kind: "historyStore", store: "none" }));

    // Selecting the «Пятёрочка» chip scopes the line chart to that store:
    // the header total AND the store's breakdown row both show 40,00 $.
    fireEvent.click(screen.getByRole("button", { name: "Пятёрочка" }));
    await waitFor(() => expect(screen.getAllByText("40,00 $").length).toBe(2));
    expect(screen.getByText(/за 8 нед\. · Пятёрочка/)).toBeInTheDocument();
    expect(screen.queryByText("55,00 $")).not.toBeInTheDocument();

    // The same chip again returns to the full scope («все или только выбранный»).
    fireEvent.click(screen.getByRole("button", { name: "Пятёрочка" }));
    await waitFor(() => expect(screen.getByText("55,00 $")).toBeInTheDocument());
  });
});
