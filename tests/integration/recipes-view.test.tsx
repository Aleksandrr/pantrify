import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { RecipesView } from "@/modules/recipes/recipes-view";
import { MealPlanTab } from "@/modules/recipes/meal-plan-tab";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

const recipesFixture = [
  {
    id: 10,
    name: "Курица с гречкой",
    description: "<p>Тушить 20 минут.</p>",
    row_created_timestamp: "2026-10-18 12:00:00",
    picture_file_name: null,
    base_servings: 4,
    desired_servings: 4,
    not_check_shoppinglist: 0,
    type: "normal",
    product_id: null,
  },
  {
    id: 11,
    name: "Сырники",
    description: null,
    row_created_timestamp: "2026-10-18 12:00:00",
    picture_file_name: null,
    base_servings: 4,
    desired_servings: 4,
    not_check_shoppinglist: 0,
    type: "normal",
    product_id: null,
  },
  {
    id: -7,
    name: "2026-10-12",
    description: null,
    row_created_timestamp: "2026-10-18 12:00:00",
    picture_file_name: null,
    base_servings: 1,
    desired_servings: 1,
    not_check_shoppinglist: 0,
    type: "mealplan-day",
    product_id: null,
  },
];

const fulfillmentsFixture = [
  {
    id: 1,
    recipe_id: 10,
    need_fulfilled: 1,
    need_fulfilled_with_shopping_list: 1,
    missing_products_count: 0,
    costs: 311.75,
    costs_per_serving: 77.94,
    calories: 115,
    due_score: 0,
    product_names_comma_separated: null,
    prices_incomplete: 0,
  },
  {
    id: 1,
    recipe_id: 11,
    need_fulfilled: 0,
    need_fulfilled_with_shopping_list: 0,
    missing_products_count: 1,
    costs: 333.75,
    costs_per_serving: 83.44,
    calories: 137,
    due_score: 1,
    product_names_comma_separated: "Творог, Яйца",
    prices_incomplete: 0,
  },
];

const sectionsFixture = [
  { id: -1, name: null, sort_number: -1, row_created_timestamp: "2026-10-18 12:00:00", time_info: null },
  { id: 5, name: "Завтрак", sort_number: 10, row_created_timestamp: "2026-10-18 12:00:00", time_info: null },
  { id: 6, name: "Обед", sort_number: 20, row_created_timestamp: "2026-10-18 12:00:00", time_info: null },
  { id: 7, name: "Ужин", sort_number: 30, row_created_timestamp: "2026-10-18 12:00:00", time_info: null },
];

function mondayIso(): string {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return `${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, "0")}-${String(monday.getDate()).padStart(2, "0")}`;
}

function mealPlanFixture(): Array<Record<string, unknown>> {
  const monday = mondayIso();
  const day = (offset: number): string => {
    const d = new Date(monday);
    d.setDate(d.getDate() + offset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  return [
    {
      id: 1,
      day: day(0),
      type: "recipe",
      recipe_id: 14,
      recipe_servings: 2,
      note: null,
      product_id: null,
      product_amount: 0,
      product_qu_id: null,
      row_created_timestamp: "2026-10-18 12:00:00",
      done: 0,
      section_id: 5,
    },
    {
      id: 2,
      day: day(1),
      type: "recipe",
      recipe_id: 10,
      recipe_servings: 4,
      note: null,
      product_id: null,
      product_amount: 0,
      product_qu_id: null,
      row_created_timestamp: "2026-10-18 12:00:00",
      done: 1,
      section_id: 6,
    },
    {
      id: 3,
      day: day(6),
      type: "note",
      recipe_id: null,
      recipe_servings: 1,
      note: "Гости — купить пирожные",
      product_id: null,
      product_amount: 0,
      product_qu_id: null,
      row_created_timestamp: "2026-10-18 12:00:00",
      done: 0,
      section_id: 7,
    },
  ];
}

function registerRecipeHandlers(): void {
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/recipes`, () => HttpResponse.json(recipesFixture)),
    http.get(`${ORIGIN}/api/grocy/recipes/fulfillment`, () => HttpResponse.json(fulfillmentsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/recipes_pos`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/objects/meal_plan`, () => HttpResponse.json(mealPlanFixture())),
    http.get(`${ORIGIN}/api/grocy/objects/meal_plan_sections`, () => HttpResponse.json(sectionsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/quantity_unit_conversions`, () => HttpResponse.json([])),
    http.get(`${ORIGIN}/api/grocy/system/config`, () => HttpResponse.json({ CURRENCY: "USD" })),
    http.get(`${ORIGIN}/api/grocy/connection`, () =>
      HttpResponse.json({ connected: true, baseUrl: "https://demo.grocy.info", source: "env", hasKey: false }),
    ),
  );
}

function renderView() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onOpenRecipe = vi.fn();
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <RecipesView onOpenRecipe={onOpenRecipe} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return { onOpenRecipe };
}

describe("RecipesView (integration, MSW)", () => {
  it("renders the catalog with fulfillment badges and hides internal mealplan rows", async () => {
    registerRecipeHandlers();
    renderView();

    expect(await screen.findByText("Курица с гречкой")).toBeInTheDocument();
    expect(await screen.findByText("Сырники")).toBeInTheDocument();
    expect(screen.queryByText("2026-10-12")).not.toBeInTheDocument();
    // Fulfilled recipe carries the "ready to cook" badge; the other one — missing count.
    expect(await screen.findByText("Можно приготовить")).toBeInTheDocument();
    expect(await screen.findByText(/не хватает 1 продукта/i)).toBeInTheDocument();
    // Costs and servings from the fulfillment row.
    expect(await screen.findAllByText(/4 порции/i)).not.toHaveLength(0);
  });

  it("opens the recipe detail when a card is clicked", async () => {
    registerRecipeHandlers();
    const { onOpenRecipe } = renderView();

    const card = await screen.findByRole("button", { name: /Курица с гречкой/ });
    await userEvent.click(card);
    expect(onOpenRecipe).toHaveBeenCalledWith(10);
  });

  it("offers the XLSX export in the bulk-action bar of the table mode (iteration #24)", async () => {
    registerRecipeHandlers();
    // The cards layout has no bulk selection — switch the list to the table.
    window.localStorage.setItem("kladovaya-list-recipes", JSON.stringify({ mode: "table", pageSize: 25 }));
    try {
      renderView();
      expect(await screen.findByText("Сырники")).toBeInTheDocument();
      await userEvent.click(screen.getByRole("checkbox", { name: "Сырники" }));
      expect(await screen.findByRole("button", { name: "XLSX" })).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem("kladovaya-list-recipes");
    }
  });

  it("batch QR labels for the selected recipes — dialog tiles one label per recipe (iteration #50)", async () => {
    registerRecipeHandlers();
    window.localStorage.setItem("kladovaya-list-recipes", JSON.stringify({ mode: "table", pageSize: 25 }));
    try {
      renderView();
      expect(await screen.findByText("Сырники")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("checkbox", { name: "Сырники" }));
      await userEvent.click(screen.getByRole("checkbox", { name: "Курица с гречкой" }));
      await userEvent.click(screen.getByRole("button", { name: "QR-коды" }));

      expect(await screen.findByRole("heading", { name: "QR-этикетки · 2" })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Сырники · Рецепты" })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Курица с гречкой · Рецепты" })).toBeInTheDocument();
      // No PUBLIC_APP_URL in the test harness → the in-app-only hint.
      expect(screen.getByText("Наведите камеру сканера на код — запись откроется в приложении")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Печать" })).toBeInTheDocument();
    } finally {
      window.localStorage.removeItem("kladovaya-list-recipes");
    }
  });
});

describe("MealPlanTab (integration, MSW)", () => {
  it("renders the week grid with sections, done state and notes", async () => {
    registerRecipeHandlers();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <MealPlanTab onOpenRecipe={() => undefined} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    expect(await screen.findAllByText("Завтрак")).not.toHaveLength(0);
    expect(await screen.findAllByText("Обед")).not.toHaveLength(0);
    expect(await screen.findAllByText("Ужин")).not.toHaveLength(0);
    // The note entry is rendered as plan text.
    expect(await screen.findByText("Гости — купить пирожные")).toBeInTheDocument();
    // Week navigation controls exist; "current week" shortcut only appears away from home.
    expect(screen.getByRole("button", { name: "Предыдущая неделя" })).toBeInTheDocument();
    expect(screen.queryByText("Текущая неделя")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Следующая неделя" }));
    expect(await screen.findByText("Текущая неделя")).toBeInTheDocument();
  });
});
