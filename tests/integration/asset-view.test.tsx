import { http, HttpResponse } from "msw";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { AssetView } from "@/modules/assets/asset-view";
import { UserentityDialog } from "@/modules/assets/asset-dialogs";
import { AppUrlProvider } from "@/components/app-url";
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

const journalEntityFixture = {
  id: 5,
  name: "journal-2",
  caption: "Журнал · Домашний инвентарь",
  description: null,
  show_in_sidebar_menu: 0,
  icon_css_class: null,
  row_created_timestamp: TS,
};

const statusFieldFixture = {
  id: 13,
  entity: "userentity-home-inventory",
  name: "status",
  caption: "Статус",
  type: "preset-list",
  config: "в эксплуатации\nв ремонте\nна хранении\nпродан\nсписан",
  default_value: null,
  sort_number: 4,
  input_required: 0,
  row_created_timestamp: TS,
  show_as_column_in_tables: 1,
};

const journalFieldFixture = (id: number, name: string, caption: string, type: string): object => ({
  id,
  entity: "userentity-journal-2",
  name,
  caption,
  type,
  config: null,
  default_value: null,
  sort_number: id,
  input_required: 0,
  row_created_timestamp: TS,
  show_as_column_in_tables: 1,
});

const journalFieldsFixture = [
  journalFieldFixture(20, "asset_id", "Запись", "number-integral"),
  journalFieldFixture(21, "from_status", "Из", "text-single-line"),
  journalFieldFixture(22, "to_status", "В", "text-single-line"),
  journalFieldFixture(23, "comment", "Комментарий", "text-multi-line"),
  journalFieldFixture(24, "author", "Кто", "text-single-line"),
];

const userobjectsFixture = [
  { id: 3, userentity_id: 2, row_created_timestamp: TS },
  { id: 4, userentity_id: 2, row_created_timestamp: TS },
];

const journalRowsFixture = [
  { id: 7, userentity_id: 5, row_created_timestamp: "2026-10-19 09:00:00" },
  { id: 8, userentity_id: 5, row_created_timestamp: "2026-10-18 09:00:00" },
];

const journalRowValues: Record<number, Record<string, unknown>> = {
  7: { asset_id: "3", from_status: "", to_status: "в эксплуатации", comment: "", author: "Demo User" },
  8: { asset_id: "4", from_status: "", to_status: "продан", comment: "продал соседу", author: "Demo User" },
};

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

const userFixture = {
  id: 1,
  username: "Demo User",
  first_name: null,
  last_name: null,
  display_name: "Demo User",
  picture_file_name: null,
  row_created_timestamp: TS,
};

function registerAssetHandlers(): void {
  registerDefaultHandlers(ORIGIN);
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json(userentitiesFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json(userobjectsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json(userfieldDefinitionsFixture)),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, () => HttpResponse.json(rowValues[3])),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/4`, () => HttpResponse.json(rowValues[4])),
    // The record dialog resolves the journal author (iteration #40).
    http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json(userFixture)),
  );
}

function renderAssetView(entityName: string | null, recordId: number | null, appUrl?: string, onOpenRecord?: (recordId: number | null) => void) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  // appUrl (iteration #48): simulates PUBLIC_APP_URL for QR-label tests —
  // undefined leaves the context unset (the legacy kladovaya:// scheme).
  const tree = (
    <AssetView
      entityName={entityName}
      recordId={recordId}
      onOpenRecord={onOpenRecord ?? vi.fn()}
      onBackToList={vi.fn()}
    />
  );
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        {appUrl === undefined ? tree : <AppUrlProvider value={appUrl}>{tree}</AppUrlProvider>}
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("AssetView (integration, MSW)", () => {
  it("renders the entity header, the fields entry point and record rows", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", null);

    // Iteration #21: the section NAME moved to the app bar only — the body
    // header is the icon + record count (the caption used to show twice in
    // a row on mobile). The count status line is the body header's text now.
    expect(await screen.findByText("2 записи")).toBeInTheDocument();
    expect(await screen.findByText("Где лежит: Гостиная")).toBeInTheDocument();
    // Iteration #22: the degraded per-field chips strip is gone — ONE entry
    // point (button + section menu) opens the full fields manager dialog.
    expect(screen.getByRole("button", { name: "Поля раздела" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Поля раздела" })).toHaveTextContent("Поля · 3");
    expect(screen.queryByRole("button", { name: "Изменить — Где лежит" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Новое поле" })).not.toBeInTheDocument();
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

  it("the record dialog carries NO fields-manager button — the pencil stays (iteration #59)", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", 3);

    await screen.findByRole("heading", { name: "Пылесос Dyson V8" });
    await userEvent.click(screen.getByRole("button", { name: "Изменить" }));

    expect(await screen.findByRole("heading", { name: "Изменить · Домашний инвентарь" })).toBeInTheDocument();
    // The «Поля · N» shortcut (iteration #38) was removed by the user's call —
    // the manager opens from the section view instead.
    expect(screen.queryByRole("button", { name: "Поля · 3" })).not.toBeInTheDocument();
    // The per-field pencil/trash affordances (#39/#40) are untouched.
    expect(screen.getByRole("button", { name: "Изменить — Где лежит" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Удалить — Где лежит" })).toBeInTheDocument();
  });

  it("clicking anywhere on a record row opens the record card (iteration #59)", async () => {
    registerAssetHandlers();
    const onOpenRecord = vi.fn();
    renderAssetView("home-inventory", null, undefined, onOpenRecord);

    await screen.findByText("Пылесос Dyson V8");
    // The subtitle area — NOT the title button: the row itself activates
    // (the title used to be the only clickable zone and gave no affordance).
    await userEvent.click(screen.getByText("Где лежит: Гостиная"));
    expect(onOpenRecord).toHaveBeenCalledWith(3);

    // The row's pencil opens the edit dialog instead — it must NOT activate.
    await userEvent.click(screen.getByRole("button", { name: "Изменить — Пылесос Dyson V8" }));
    expect(await screen.findByRole("heading", { name: "Изменить · Домашний инвентарь" })).toBeInTheDocument();
    expect(onOpenRecord).toHaveBeenCalledTimes(1);
  });

  it("edits one field right from the record dialog — per-field pencil (iteration #39)", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", 3);

    await screen.findByRole("heading", { name: "Пылесос Dyson V8" });
    await userEvent.click(screen.getByRole("button", { name: "Изменить" }));
    await screen.findByRole("heading", { name: "Изменить · Домашний инвентарь" });

    // Each field's label row carries its own pencil (aria-labelled by caption).
    await userEvent.click(screen.getByRole("button", { name: "Изменить — Где лежит" }));

    // The nested field editor opens with the caption prefilled — no need to
    // open the full fields manager to rename/retype one field.
    expect(await screen.findByRole("heading", { name: "Изменить · Где лежит" })).toBeInTheDocument();
    expect(screen.getByLabelText("Название поля")).toHaveValue("Где лежит");
  });

  it("deletes a field right from the record dialog — trash beside the pencil (iteration #40)", async () => {
    registerAssetHandlers();
    const deleted: number[] = [];
    server.use(
      http.delete(`${ORIGIN}/api/grocy/objects/userfields/:id`, ({ params }) => {
        deleted.push(Number(params.id));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", 3);

    await screen.findByRole("heading", { name: "Пылесос Dyson V8" });
    await userEvent.click(screen.getByRole("button", { name: "Изменить" }));
    await screen.findByRole("heading", { name: "Изменить · Домашний инвентарь" });

    // The trash sits beside the pencil on every field's label row.
    await userEvent.click(screen.getByRole("button", { name: "Удалить — Где лежит" }));

    // Confirmed deletion — the values-loss warning is spelled out.
    expect(await screen.findByText("Значения поля во всех записях будут потеряны")).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Удалить" }));
    await waitFor(() => expect(deleted).toEqual([11]));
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
    // This test is about the icon + slug — no journal entity on top, so the
    // only userentities POST is the section itself (deterministic count).
    await userEvent.click(screen.getByRole("checkbox", { name: "Вести журнал" }));
    await userEvent.click(await screen.findByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(created).toHaveLength(1);
    });
    expect(created[0]?.body.name).toBe("domashnyaya-aptechka");
    expect(created[0]?.body.icon_css_class).toBe("fa-solid fa-key");
  });
});

// ── lifecycle (iteration #14): status field + hidden journal entity ────────

const lifecycleRowValues: Record<number, Record<string, unknown>> = {
  3: { name: "Пылесос Dyson V8", room: "Гостиная", link: null, status: "в эксплуатации" },
  4: { name: "Тостер", room: "Кухня", link: null, status: "продан" },
};

function registerLifecycleHandlers(): void {
  registerDefaultHandlers(ORIGIN);
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () =>
      HttpResponse.json([...userentitiesFixture, journalEntityFixture]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () =>
      HttpResponse.json([...userobjectsFixture, ...journalRowsFixture]),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () =>
      HttpResponse.json([...userfieldDefinitionsFixture, statusFieldFixture, ...journalFieldsFixture]),
    ),
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json({
        id: 1,
        username: "Demo User",
        first_name: null,
        last_name: null,
        display_name: "Demo User",
        picture_file_name: null,
        row_created_timestamp: TS,
      }),
    ),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, () =>
      HttpResponse.json(lifecycleRowValues[3]),
    ),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/4`, () =>
      HttpResponse.json(lifecycleRowValues[4]),
    ),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-journal-2/7`, () => HttpResponse.json(journalRowValues[7])),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-journal-2/8`, () => HttpResponse.json(journalRowValues[8])),
  );
}

describe("AssetView lifecycle (integration, MSW)", () => {
  it("default «Активные» chip hides sold records; «Все» brings them back", async () => {
    registerLifecycleHandlers();
    renderAssetView("home-inventory", null);

    expect(await screen.findByText("Пылесос Dyson V8")).toBeInTheDocument();
    expect(screen.queryByText("Тостер")).not.toBeInTheDocument();
    // Chips with live counters; «Все 2» reveals the sold toaster.
    const allChip = screen.getByRole("button", { name: /Все/ });
    expect(allChip).toHaveTextContent("2");
    await userEvent.click(allChip);
    expect(await screen.findByText("Тостер")).toBeInTheDocument();
  });

  it("record detail shows the journal history behind the «История» button (iteration #39)", async () => {
    registerLifecycleHandlers();
    renderAssetView("home-inventory", 3);

    expect(await screen.findByRole("heading", { name: "Пылесос Dyson V8" })).toBeInTheDocument();
    // The inline timeline section is GONE — the button in the actions row
    // carries the entries count instead (arrives with the journal query).
    expect(screen.queryByText("История изменений")).not.toBeInTheDocument();
    const historyButton = screen.getByRole("button", { name: /История/ });
    await waitFor(() => expect(historyButton).toHaveTextContent("1"));

    await userEvent.click(historyButton);
    // The dialog lists the record's journal entries from the hidden entity.
    expect(await screen.findByRole("heading", { name: "История · Пылесос Dyson V8" })).toBeInTheDocument();
    expect(await screen.findByText(/→ в эксплуатации/)).toBeInTheDocument();
    expect(screen.getByText("Demo User")).toBeInTheDocument();
    // Two «Закрыть» buttons: the footer one and the dialog's built-in X —
    // the footer button is the first in DOM order.
    const closeButtons = screen.getAllByRole("button", { name: "Закрыть" });
    await userEvent.click(closeButtons[0] ?? (() => { throw new Error("close button"); })());
    await waitFor(() =>
      expect(screen.queryByRole("heading", { name: "История · Пылесос Dyson V8" })).not.toBeInTheDocument(),
    );
  });

  it("a status transition writes the status PUT and a journal row", async () => {
    registerLifecycleHandlers();
    const statusPut: unknown[] = [];
    const journalCreated: unknown[] = [];
    const journalValuePuts: Record<string, unknown> = {};
    server.use(
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, async ({ request }) => {
        statusPut.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, async ({ request }) => {
        journalCreated.push(await request.json());
        return HttpResponse.json({ created_object_id: 77 });
      }),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-journal-2/77`, async ({ request }) => {
        journalValuePuts.body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", 3);

    await screen.findByRole("heading", { name: "Пылесос Dyson V8" });
    await userEvent.click(screen.getByRole("button", { name: "Сменить статус" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "в ремонте" }));

    await waitFor(() => expect(statusPut).toEqual([{ status: "в ремонте" }]));
    await waitFor(() => expect(journalCreated).toEqual([{ userentity_id: 5 }]));
    await waitFor(() =>
      expect(journalValuePuts.body).toEqual({
        asset_id: "3",
        from_status: "в эксплуатации",
        to_status: "в ремонте",
        comment: "",
        author: "Demo User",
      }),
    );
  });

  it("a record edit through the dialog journals every changed field (iteration #40)", async () => {
    registerLifecycleHandlers();
    const recordPuts: unknown[] = [];
    const journalCreated: unknown[] = [];
    const journalPuts: unknown[] = [];
    const fieldEnsures: Record<string, unknown>[] = [];
    server.use(
      http.put(`${ORIGIN}/api/grocy/objects/userobjects/3`, () => new HttpResponse(null, { status: 204 })),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, async ({ request }) => {
        recordPuts.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
      // The old journal fixture lacks the «field» column — it must be ensured
      // (idempotently) before the first per-field append.
      http.post(`${ORIGIN}/api/grocy/objects/userfields`, async ({ request }) => {
        fieldEnsures.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ created_object_id: 50 });
      }),
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, async ({ request }) => {
        journalCreated.push(await request.json());
        return HttpResponse.json({ created_object_id: 77 });
      }),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-journal-2/77`, async ({ request }) => {
        journalPuts.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", 3);

    await screen.findByRole("heading", { name: "Пылесос Dyson V8" });
    await userEvent.click(screen.getByRole("button", { name: "Изменить" }));
    await screen.findByRole("heading", { name: "Изменить · Домашний инвентарь" });

    const name = screen.getByLabelText("Название");
    await userEvent.clear(name);
    await userEvent.type(name, "Пылесос Dyson V10");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    // The record PUT carries every live field value.
    await waitFor(() => expect(recordPuts).toHaveLength(1));
    expect(recordPuts[0]).toMatchObject({
      name: "Пылесос Dyson V10",
      room: "Гостиная",
      status: "в эксплуатации",
    });
    // The pre-#40 journal is migrated lazily: the «field» column is created.
    await waitFor(() => expect(fieldEnsures).toHaveLength(1));
    expect(fieldEnsures[0]).toMatchObject({ entity: "userentity-journal-2", name: "field", caption: "Поле" });
    // One journal row per changed field — attributed to the record + author.
    await waitFor(() => expect(journalCreated).toEqual([{ userentity_id: 5 }]));
    await waitFor(() => expect(journalPuts).toHaveLength(1));
    expect(journalPuts[0]).toEqual({
      asset_id: "3",
      field: "Название",
      from_status: "Пылесос Dyson V8",
      to_status: "Пылесос Dyson V10",
      comment: "",
      author: "Demo User",
    });
  });

  it("creating a record with the journal on journals the filled fields (iteration #40)", async () => {
    registerLifecycleHandlers();
    const created: unknown[] = [];
    const journalPuts: unknown[] = [];
    let objectCounter = 0;
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userobjects`, async ({ request }) => {
        created.push(await request.json());
        objectCounter += 1;
        // First POST — the record itself (id 9); the journal row follows (77).
        return HttpResponse.json({ created_object_id: objectCounter === 1 ? 9 : 77 });
      }),
      http.post(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json({ created_object_id: 50 })),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/9`, () => new HttpResponse(null, { status: 204 })),
      http.put(`${ORIGIN}/api/grocy/userfields/userentity-journal-2/77`, async ({ request }) => {
        journalPuts.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", null);

    await screen.findByText("Пылесос Dyson V8");
    await userEvent.click(screen.getByRole("button", { name: "Новая запись" }));
    const name = await screen.findByLabelText("Название");
    await userEvent.type(name, "Робот-пылесос");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    // The record row, then one journal row for the single filled field —
    // untouched blanks (room/link/status at their defaults) journal nothing.
    await waitFor(() => expect(created).toEqual([{ userentity_id: 2 }, { userentity_id: 5 }]));
    await waitFor(() => expect(journalPuts).toHaveLength(1));
    expect(journalPuts[0]).toEqual({
      asset_id: "9",
      field: "Название",
      from_status: "",
      to_status: "Робот-пылесос",
      comment: "",
      author: "Demo User",
    });
  });

  it("creation checkbox creates ONLY the journal entity — no section fields (iteration #16)", async () => {
    registerLifecycleHandlers();
    const createdFields: Record<string, unknown>[] = [];
    let journalEntityCreated = false;
    // The entities GET must become stateful: ensureJournalEntity re-fetches
    // the list right after creating the journal and expects to see it.
    let journalCreated: Record<string, unknown> | null = null;
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userentities`, () =>
        HttpResponse.json(
          journalCreated === null
            ? [...userentitiesFixture, journalEntityFixture]
            : [...userentitiesFixture, journalEntityFixture, journalCreated],
        ),
      ),
      http.post(`${ORIGIN}/api/grocy/objects/userentities`, async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        if (body.name === "tehnika") return HttpResponse.json({ created_object_id: 9 });
        journalEntityCreated = true;
        expect(body.name).toBe("journal-9");
        expect(body.show_in_sidebar_menu).toBe(0);
        journalCreated = {
          id: 10,
          name: "journal-9",
          caption: "Журнал · Техника",
          description: null,
          show_in_sidebar_menu: 0,
          icon_css_class: null,
          row_created_timestamp: TS,
        };
        return HttpResponse.json({ created_object_id: 10 });
      }),
      http.post(`${ORIGIN}/api/grocy/objects/userfields`, async ({ request }) => {
        createdFields.push((await request.json()) as Record<string, unknown>);
        return HttpResponse.json({ created_object_id: Date.now() });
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

    // Checkbox is on by default — «Вести журнал».
    const checkbox = await screen.findByRole("checkbox", { name: "Вести журнал" });
    expect(checkbox).toBeChecked();
    await userEvent.type(await screen.findByLabelText("Название"), "Техника");
    await userEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => expect(journalEntityCreated).toBe(true), { timeout: 4000 });
    const fieldNames = createdFields.map((field) => field.name);
    // The journal's OWN six fields — and nothing on the section itself:
    // the field kit (name/status/dates/warranty) is gone by design (#16).
    expect(fieldNames).toEqual(
      expect.arrayContaining(["asset_id", "field", "from_status", "to_status", "comment", "author"]),
    );
    expect(fieldNames).not.toContain("status");
    expect(fieldNames).not.toContain("warranty_until");
    expect(createdFields.every((field) => field.entity === "userentity-journal-9")).toBe(true);
  });

  it("opens the fields manager from the section editor (iteration #38)", async () => {
    registerAssetHandlers();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <UserentityDialog entity={userentitiesFixture[0] as never} onClose={() => undefined} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    // The editor shows the section's field count and the manage button.
    expect(await screen.findByText("Поля · 3")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Поля раздела" }));

    // The nested manager lists the section's fields.
    expect(await screen.findByRole("heading", { name: "Поля · Домашний инвентарь" })).toBeInTheDocument();
    expect(screen.getByText("Текст · в списке")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Новое поле" })).toBeInTheDocument();
  });
});

describe("SectionFieldsDialog (iteration #22, MSW)", () => {
  it("lists every field with type labels, reorders and deletes", async () => {
    registerAssetHandlers();
    const puts: { id: number; body: unknown }[] = [];
    let deleted = 0;
    server.use(
      http.put(`${ORIGIN}/api/grocy/objects/userfields/:id`, async ({ request, params }) => {
        puts.push({ id: Number(params.id), body: await request.json() });
        return new HttpResponse(null, { status: 204 });
      }),
      http.delete(`${ORIGIN}/api/grocy/objects/userfields/:id`, () => {
        deleted += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    renderAssetView("home-inventory", null);

    await screen.findByText("Пылесос Dyson V8");
    await userEvent.click(screen.getByRole("button", { name: "Поля раздела" }));

    // The full list: caption + type label per field.
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText("Поля · Домашний инвентарь")).toBeInTheDocument();
    expect(within(dialog).getByText("Название")).toBeInTheDocument();
    // Type label + badges render as one line per row («в списке» = the
    // show-as-column flag of the fixture fields).
    expect(within(dialog).getByText("Текст · в списке")).toBeInTheDocument();
    expect(within(dialog).getByText("Где лежит")).toBeInTheDocument();
    expect(within(dialog).getByText("Список (один вариант) · в списке")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Ссылка").length).toBe(2); // caption + type

    // Reorder: move the first field down — ALL fields get renumbered 1..N
    // (explicit sort_number per PUT, nothing else in the bodies).
    await userEvent.click(within(dialog).getAllByRole("button", { name: "Переместить ниже" })[0]!);
    await waitFor(() => expect(puts).toHaveLength(3));
    expect(puts.map((p) => p.id)).toEqual([11, 10, 12]);
    expect(puts.map((p) => p.body)).toEqual([{ sort_number: 1 }, { sort_number: 2 }, { sort_number: 3 }]);

    // Delete: the row button opens the confirmation, confirm sends the DELETE.
    await userEvent.click(within(dialog).getByRole("button", { name: "Удалить — Ссылка" }));
    await userEvent.click(await screen.findByRole("button", { name: "Удалить" }));
    await waitFor(() => expect(deleted).toBe(1));
  });

  it("opens the nested field editor from the footer for a NEW field", async () => {
    registerAssetHandlers();
    const posts: unknown[] = [];
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/userfields`, async ({ request }) => {
        posts.push(await request.json());
        return HttpResponse.json({ created_object_id: 30 });
      }),
    );
    renderAssetView("home-inventory", null);

    await screen.findByText("Пылесос Dyson V8");
    await userEvent.click(screen.getByRole("button", { name: "Поля раздела" }));
    await userEvent.click(await screen.findByRole("button", { name: "Новое поле" }));

    // The nested editor opens on top of the manager with an empty caption.
    const caption = await screen.findByLabelText("Название поля");
    await userEvent.type(caption, "Гарантия");
    await userEvent.click(screen.getAllByRole("button", { name: "Сохранить" })[0]!);

    // The new field lands BELOW the existing three (sort 4 = max + 1).
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toMatchObject({
      entity: "userentity-home-inventory",
      caption: "Гарантия",
      type: "text-single-line",
      sort_number: 4,
    });
  });

  it("batch QR labels for the selected rows — dialog tiles one label per record (iteration #48)", async () => {
    registerAssetHandlers();
    // PUBLIC_APP_URL configured: the labels carry absolute deep links and
    // the hint switches to the outside-the-app wording.
    renderAssetView("home-inventory", null, "https://pantrify.example.com");
    await screen.findByText("Пылесос Dyson V8");

    // Select two rows via their checkboxes (labelled by the record title).
    await userEvent.click(screen.getByRole("checkbox", { name: "Пылесос Dyson V8" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Тостер" }));

    // The bulk bar gains the QR action.
    await userEvent.click(screen.getByRole("button", { name: "QR-коды" }));

    expect(await screen.findByRole("heading", { name: "QR-этикетки · 2" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Пылесос Dyson V8 · Домашний инвентарь" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Тостер · Домашний инвентарь" })).toBeInTheDocument();
    expect(
      screen.getByText("В коде — ссылка на запись: открывается камерой телефона в браузере и сканером приложения"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Печать" })).toBeInTheDocument();
    // The dialog carries its close controls (footer + the built-in X, which
    // shares the same sr-only name «Закрыть»).
    const qrDialog = screen.getByRole("dialog");
    expect(within(qrDialog).getAllByRole("button", { name: "Закрыть" }).length).toBeGreaterThan(0);
  });

  it("batch QR without PUBLIC_APP_URL keeps the in-app-only hint (legacy scheme)", async () => {
    registerAssetHandlers();
    renderAssetView("home-inventory", null);
    await screen.findByText("Пылесос Dyson V8");

    await userEvent.click(screen.getByRole("checkbox", { name: "Тостер" }));
    await userEvent.click(screen.getByRole("button", { name: "QR-коды" }));

    expect(await screen.findByRole("heading", { name: "QR-этикетки · 1" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Тостер · Домашний инвентарь" })).toBeInTheDocument();
    expect(screen.getByText("Наведите камеру сканера на код — запись откроется в приложении")).toBeInTheDocument();
  });
});
