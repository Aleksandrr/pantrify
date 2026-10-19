import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { AssetView } from "@/modules/assets/asset-view";
import { UserentityDialog } from "@/modules/assets/asset-dialogs";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-18 12:00:00";

const userentitiesFixture = [
  {
    id: 2,
    name: "home-inventory",
    caption: "Домашний инвентарь",
    description: "Техника и вещи на учёте",
    show_in_sidebar_menu: 1,
    icon_css_class: null,
    row_created_timestamp: TS,
  },
];

const userobjectsFixture = [
  { id: 3, userentity_id: 2, row_created_timestamp: TS },
  { id: 4, userentity_id: 2, row_created_timestamp: TS },
];

const userfieldDefinitionsFixture = [
  {
    id: 10,
    entity: "userentity-home-inventory",
    name: "name",
    caption: "Название",
    type: "text-single-line",
    config: null,
    default_value: null,
    sort_number: 1,
    input_required: 0,
    row_created_timestamp: TS,
    show_as_column_in_tables: 1,
  },
  {
    id: 11,
    entity: "userentity-home-inventory",
    name: "room",
    caption: "Где лежит",
    type: "preset-list",
    config: "Кухня\nГостиная",
    default_value: null,
    sort_number: 2,
    input_required: 0,
    row_created_timestamp: TS,
    show_as_column_in_tables: 1,
  },
  {
    id: 12,
    entity: "userentity-home-inventory",
    name: "link",
    caption: "Ссылка",
    type: "link",
    config: null,
    default_value: null,
    sort_number: 3,
    input_required: 0,
    row_created_timestamp: TS,
    show_as_column_in_tables: 0,
  },
];

const rowValues: Record<number, Record<string, unknown>> = {
  3: { name: "Пылесос Dyson V8", room: "Гостиная", link: "https://example.com/dyson" },
  4: { name: "Тостер", room: "Кухня", link: null },
};

function registerAssetHandlers(): void {
  registerDefaultHandlers(ORIGIN);
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json(userentitiesFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json(userobjectsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json(userfieldDefinitionsFixture)),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, () => HttpResponse.json(rowValues[3])),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/4`, () => HttpResponse.json(rowValues[4])),
  );
}

function renderAssetView(entityName: string | null, recordId: number | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <AssetView
          entityName={entityName}
          recordId={recordId}
          onOpenRecord={vi.fn()}
          onBackToList={vi.fn()}
        />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AssetView (integration, MSW)", () => {
  it("renders the entity header, field chips and record rows", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", null);

    expect(await screen.findByRole("heading", { name: "Домашний инвентарь" })).toBeInTheDocument();
    expect(await screen.findByText("Где лежит: Гостиная")).toBeInTheDocument();
    // Field management chips (aria-labelled with the edit action).
    expect(screen.getByRole("button", { name: "Изменить — Название" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Новое поле" })).toBeInTheDocument();
  });

  it("opens the record detail page with rich values", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", 3);

    expect(await screen.findByRole("heading", { name: "Пылесос Dyson V8" })).toBeInTheDocument();
    // The link field renders as an anchor (not plain text).
    const link = await screen.findByRole("link", { name: "https://example.com/dyson" });
    expect(link).toHaveAttribute("href", "https://example.com/dyson");
    expect(link).toHaveAttribute("target", "_blank");
    // The preset-list value renders in the facts list.
    expect(screen.getByText("Гостиная")).toBeInTheDocument();
  });

  it("creates a record through the dialog (row + userfields)", async () => {
    registerAssetHandlers();
    let createdBody: unknown = null;
    let userfieldsBody: unknown = null;
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, async ({ request }) => {
        createdBody = await request.json();
        return HttpResponse.json({ created_object_id: 9 });
      }),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/9`, async ({ request }) => {
        userfieldsBody = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", null);

    await screen.findByText("Пылесос Dyson V8");
    await userEvent.click(screen.getByRole("button", { name: "Новая запись" }));

    const name = await screen.findByLabelText("Название");
    await userEvent.type(name, "Робот-пылесос");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(createdBody).toEqual({ userentity_id: 2 }));
    await waitFor(() => expect(userfieldsBody).toMatchObject({ name: "Робот-пылесос" }));
  });

  it("shows the not-found state for a stale entity deep-link", async () => {
    registerAssetHandlers();
    renderAssetView("missing-entity", null);

    expect(await screen.findByText("Раздел не найден — возможно, он был удалён")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "На главную" })).toBeInTheDocument();
  });
});

describe("UserentityDialog icon picker + auto-slug (iteration #11, MSW)", () => {
  it("picks an icon visually and saves a transliterated technical name", async () => {
    registerAssetHandlers();
    const created: { url: string; body: Record<string, unknown> }[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userentities`, async ({ request }) => {
        created.push({
          url: new URL(request.url).pathname,
          body: (await request.json()) as Record<string, unknown>,
        });
        return HttpResponse.json({ created_object_id: "7" });
      }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <UserentityDialog entity={null} onClose={() => undefined} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    // Only the caption is asked of the user — no CSS classes, no latin codes.
    const captionInput = await screen.findByLabelText("Название");
    await userEvent.type(captionInput, "Домашняя аптечка");
    expect(screen.queryByLabelText(/CSS/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/латиницей/i)).not.toBeInTheDocument();

    // The icon picker: trigger opens a visual grid, clicking an icon selects it.
    await userEvent.click(screen.getByRole("button", { name: /Обычный/ }));
    await userEvent.click(await screen.findByRole("radio", { name: "Ключи" }));
    await userEvent.click(await screen.findByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(created).toHaveLength(1);
    });
    expect(created[0]?.body.name).toBe("domashnyaya-aptechka");
    expect(created[0]?.body.icon_css_class).toBe("fa-solid fa-key");
  });
});
