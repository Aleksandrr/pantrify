import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { AssetView } from "@/modules/assets/asset-view";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-11-03 12:00:00";

/** Record card vs hostile userfield values (iteration #67): stored link
 *  values are untrusted (XLSX/CSV import, hand edits) — javascript:/data:
 *  URIs must render as INERT TEXT, never a live anchor (PAT javascript-URI).
 *  Control case: a safe https link still renders as a link. */

const userentitiesFixture = [
  {
    id: 2,
    name: "home-inventory",
    caption: "Домашний инвентарь",
    description: null,
    show_in_sidebar_menu: 1,
    icon_css_class: null,
    row_created_timestamp: TS,
  },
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
  {
    id: 13,
    entity: "userentity-home-inventory",
    name: "linktitled",
    caption: "Ссылка с заголовком",
    type: "link-with-title",
    config: null,
    default_value: null,
    sort_number: 4,
    input_required: 0,
    row_created_timestamp: TS,
    show_as_column_in_tables: 0,
  },
];

const userobjectsFixture = [{ id: 3, userentity_id: 2, row_created_timestamp: TS }];

const hostileRowValues = {
  name: "Нож шефский",
  link: "javascript:alert(document.cookie)",
  linktitled: JSON.stringify({ title: "Открыть меня", link: "data:text/html,<script>alert(1)</script>" }),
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

function registerHostileHandlers(): void {
  registerDefaultHandlers(ORIGIN);
  server.use(
    http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json(userentitiesFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json(userobjectsFixture)),
    http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json(userfieldDefinitionsFixture)),
    http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, () => HttpResponse.json(hostileRowValues)),
    http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json(userFixture)),
  );
}

function renderAssetView(recordId: number | null): void {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <AssetView entityName="home-inventory" recordId={recordId} onOpenRecord={() => undefined} onBackToList={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("record card vs hostile values (integration, MSW)", () => {
  it("renders javascript:/data: links as inert text — no hostile anchors", async () => {
    registerHostileHandlers();
    renderAssetView(3);

    expect(await screen.findByRole("heading", { name: "Нож шефский" })).toBeInTheDocument();
    // The values are VISIBLE as text (data is never hidden — #65 convention)…
    expect(await screen.findByText("javascript:alert(document.cookie)")).toBeInTheDocument();
    expect(screen.getByText("Открыть меня")).toBeInTheDocument();
    // …but no anchor carries a hostile scheme anywhere in the card.
    const hostileAnchors = Array.from(document.querySelectorAll("a")).filter((a) =>
      /^(javascript|data|vbscript):/i.test(a.getAttribute("href") ?? ""),
    );
    expect(hostileAnchors).toHaveLength(0);
    // The link label does not open anything: it is not a link role at all.
    expect(screen.queryByRole("link", { name: "javascript:alert(document.cookie)" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Открыть меня" })).not.toBeInTheDocument();
  });

  it("control: a safe https link still renders as a clickable anchor", async () => {
    registerDefaultHandlers(ORIGIN);
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json(userentitiesFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/userobjects`, () => HttpResponse.json(userobjectsFixture)),
      http.get(`${ORIGIN}/api/grocy/objects/userfields`, () => HttpResponse.json(userfieldDefinitionsFixture)),
      http.get(`${ORIGIN}/api/grocy/userfields/userentity-home-inventory/3`, () =>
        HttpResponse.json({
          name: "Пылесос",
          link: "https://example.com/dyson",
          linktitled: JSON.stringify({ title: "Обзор", link: "https://example.com/review" }),
        }),
      ),
      http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json(userFixture)),
    );
    renderAssetView(3);
    expect(await screen.findByRole("heading", { name: "Пылесос" })).toBeInTheDocument();
    const link = await screen.findByRole("link", { name: "https://example.com/dyson" });
    expect(link).toHaveAttribute("href", "https://example.com/dyson");
    expect(await screen.findByRole("link", { name: "Обзор" })).toHaveAttribute("href", "https://example.com/review");
  });
});
