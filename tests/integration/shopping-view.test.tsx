import { http, HttpResponse } from "msw";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ShoppingView } from "@/modules/shopping/shopping-view";
import { overrideQueueStore, createMemoryQueueStore } from "@/modules/offline/queue-storage";
import { server } from "../msw-server";
import { productsFixture } from "./shopping-fixtures";

const ORIGIN = "http://localhost:3000";

beforeEach(() => {
  // No IndexedDB in happy-dom — deterministic in-memory queue for every test.
  overrideQueueStore(createMemoryQueueStore());
});

function renderView() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <ShoppingView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ShoppingView (integration, MSW)", () => {
  it("renders list items with groups and a done section, then toggles done via PUT", async () => {
    const put = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () =>
        HttpResponse.json([
          { id: 2, shopping_list_id: 1, product_id: 3, note: null, amount: 1, qu_id: 3, done: 0, row_created_timestamp: "2026-10-17 00:50:09" },
          { id: 5, shopping_list_id: 1, product_id: null, note: "Some good snacks", amount: 1, qu_id: null, done: 1, row_created_timestamp: "2026-10-17 00:50:09" },
        ]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () =>
        HttpResponse.json([{ id: 1, name: "Sweets", description: null, row_created_timestamp: "2026-10-17 00:50:06", active: 1 }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () =>
        HttpResponse.json([{ id: 3, name: "Piece", description: null, name_plural: null, plural_forms: null, row_created_timestamp: "2026-10-17 00:50:05", active: 1 }]),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/shopping_list/2`, () => {
        put();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderView();

    expect(await screen.findByText("Chocolate")).toBeInTheDocument();
    expect(screen.getByText("Sweets")).toBeInTheDocument();
    // Купленное сворачивается в отдельную секцию со счётчиком (и есть в сводке на XL).
    expect(screen.getAllByText("Куплено").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /Куплено/ }));
    expect(await screen.findByText("Some good snacks")).toBeInTheDocument();

    const checkbox = screen.getAllByRole("checkbox").find((el) => el.getAttribute("aria-checked") === "false");
    expect(checkbox).toBeDefined();
    fireEvent.click(checkbox as HTMLElement);

    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  });

  it("removes an item via DELETE", async () => {
    const del = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () =>
        HttpResponse.json([
          { id: 2, shopping_list_id: 1, product_id: 3, note: null, amount: 1, qu_id: 3, done: 0, row_created_timestamp: "2026-10-17 00:50:09" },
        ]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () => HttpResponse.json([])),
      http.delete(`${ORIGIN}/api/grocy/objects/shopping_list/2`, () => {
        del();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderView();
    fireEvent.click(await screen.findByRole("button", { name: "Убрать" }));

    await waitFor(() => expect(del).toHaveBeenCalledTimes(1));
  });

  it("adds a product through the inline field via the add-product endpoint", async () => {
    const addProduct = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () => HttpResponse.json([])),
      http.post(`${ORIGIN}/api/grocy/stock/shoppinglist/add-product`, () => {
        addProduct();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderView();

    // Empty state is shown with the illustration.
    expect(await screen.findByText("Список пуст")).toBeInTheDocument();

    // Inline add (iteration #12): type a name, pick the suggestion.
    const field = await screen.findByRole("searchbox", { name: "Добавить продукт…" });
    fireEvent.change(field, { target: { value: "Choc" } });
    fireEvent.click(await screen.findByRole("option", { name: "Chocolate" }));

    await waitFor(() => expect(addProduct).toHaveBeenCalledTimes(1));
  });

  it("adds a note row through the inline field via the note endpoint", async () => {
    const addNote = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () => HttpResponse.json([])),
      http.post(`${ORIGIN}/api/grocy/objects/shopping_list`, () => {
        addNote();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderView();
    expect(await screen.findByText("Список пуст")).toBeInTheDocument();

    const field = await screen.findByRole("searchbox", { name: "Добавить продукт…" });
    fireEvent.change(field, { target: { value: "Хлеб для тостов" } });
    fireEvent.click(await screen.findByRole("button", { name: 'Добавить заметку «Хлеб для тостов»' }));

    await waitFor(() => expect(addNote).toHaveBeenCalledTimes(1));
  });

  it("offers creating a new product inline (form opens with the typed name)", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () => HttpResponse.json([])),
    );

    renderView();
    expect(await screen.findByText("Список пуст")).toBeInTheDocument();

    const field = await screen.findByRole("searchbox", { name: "Добавить продукт…" });
    fireEvent.change(field, { target: { value: "Гречка" } });
    fireEvent.click(await screen.findByRole("button", { name: 'Создать продукт «Гречка»' }));

    // The product form opens with the name prefilled.
    expect(await screen.findByRole("heading", { name: "Добавить · Товары" })).toBeInTheDocument();
    expect((await screen.findByLabelText("Название")) as HTMLInputElement).toHaveValue("Гречка");
  });

  it("creates a new purchase (shopping list) via POST /objects/shopping_lists", async () => {
    const createList = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
        HttpResponse.json([{ id: 1, name: "Shopping list", description: null, row_created_timestamp: "2026-10-17 00:50:06" }]),
      ),
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/products`, () => HttpResponse.json(productsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/product_groups`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/objects/quantity_units`, () => HttpResponse.json([])),
      http.post(`${ORIGIN}/api/grocy/objects/shopping_lists`, () => {
        createList();
        return HttpResponse.json({ created_object_id: 7 });
      }),
    );

    renderView();

    fireEvent.click(await screen.findByRole("button", { name: /Новая покупка/ }));
    fireEvent.change(await screen.findByLabelText("Название"), {
      target: { value: "Поход в «Пятёрочку»" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(createList).toHaveBeenCalledTimes(1));
  });
});
