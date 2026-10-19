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
    expect(screen.getByText("Позиций в покупках")).toBeInTheDocument();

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

    const widget = await screen.findByRole("button", { name: /Истекает срок/ });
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
});
