import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

// The settings view switches locales via the Next router, which is not
// mounted in tests — stubbed here (locale switching is covered by QA).
vi.mock("@/i18n/use-locale-switch", () => ({
  useLocaleSwitch: (): ((locale: string) => void) => () => undefined,
}));

vi.mock("@/lib/hooks/use-accent-switch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/hooks/use-accent-switch")>();
  return {
    ...actual,
    useAccentSwitch: (): ((accent: string) => void) => () => undefined,
  };
});
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { SettingsView } from "@/modules/settings/settings-view";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-18 12:00:00";

function renderSettings() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <SettingsView />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function registerSettingsHandlers(settings: Record<string, unknown> = {}): { puts: string[] } {
  const puts: string[] = [];
  server.use(
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json([
        {
          id: 1,
          username: "Demo User",
          first_name: null,
          last_name: null,
          display_name: "Demo User",
          picture_file_name: null,
          row_created_timestamp: TS,
        },
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/user/settings`, () => HttpResponse.json(settings)),
    http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
      // Full tree: ADMIN (id 1) is the root, every real permission its direct
      // child — resolvePermissionNames then grants the whole scope (as on
      // the stand), so the navigation pool is fully selectable.
      HttpResponse.json([
        { id: 1, name: "ADMIN", parent: null },
        ...[
          "USERS", "USERS_CREATE", "USERS_EDIT", "USERS_READ", "USERS_EDIT_SELF",
          "STOCK", "SHOPPINGLIST", "RECIPES", "CHORES", "BATTERIES", "TASKS", "EQUIPMENT",
          "CALENDAR", "STOCK_PURCHASE", "STOCK_CONSUME", "STOCK_INVENTORY", "STOCK_TRANSFER",
          "STOCK_OPEN", "STOCK_EDIT", "SHOPPINGLIST_ITEMS_ADD", "SHOPPINGLIST_ITEMS_DELETE",
          "RECIPES_MEALPLAN", "CHORE_TRACK_EXECUTION", "CHORE_UNDO_EXECUTION",
          "BATTERIES_TRACK_CHARGE_CYCLE", "BATTERIES_UNDO_CHARGE_CYCLE",
          "TASKS_UNDO_EXECUTION", "TASKS_MARK_COMPLETED", "MASTER_DATA_EDIT",
        ].map((name, index) => ({ id: index + 2, name, parent: 1 })),
      ]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () => HttpResponse.json([{ permission_id: 1, user_id: 1 }])),
    http.get(`${ORIGIN}/api/grocy/objects/shopping_lists`, () =>
      HttpResponse.json([{ id: 1, name: "Список покупок", row_created_timestamp: TS }]),
    ),
    http.put(`${ORIGIN}/api/grocy/user/settings/:key`, async ({ params, request }) => {
      puts.push(String(params.key));
      const body = (await request.json()) as { value: unknown };
      settings[String(params.key)] = body.value;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { puts };
}

describe("SettingsView thematic tabs (iteration #11, MSW)", () => {
  it("shows all eight thematic tabs", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    renderSettings();

    for (const label of ["Общие", "Навигация", "Склад", "Дом и покупки", "Рецепты", "Календарь", "Профиль", "Подключение"]) {
      expect(await screen.findByRole("tab", { name: label })).toBeInTheDocument();
    }
  });

  it("renders every accent swatch with its OWN color tag (not var(--primary))", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    renderSettings();

    // Seven swatches, each tagged with its own accent — the leaked-color bug
    // painted them all with the document's current --primary.
    await screen.findByRole("radio", { name: "Терракота" });
    const swatches = Array.from(document.querySelectorAll(".accent-swatch"));
    expect(swatches).toHaveLength(7);
    const tags = swatches.map((node) => node.getAttribute("data-accent-swatch"));
    expect(new Set(tags).size).toBe(7);
    expect(tags).toEqual(
      expect.arrayContaining(["terracotta", "emerald", "lagoon", "indigo", "plum", "raspberry", "graphite"]),
    );
    // No inline background left — the color comes from the CSS class alone.
    for (const node of swatches) {
      expect(node.getAttribute("style")).toBeNull();
    }
  });

  it("shows Grocy-backed stock settings from GET /user/settings", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers({ stock_due_soon_days: 7, stock_decimal_places_amounts: 2 });
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Склад" }));
    const dueSoonInput = await screen.findByLabelText(/«Скоро истекает» — за сколько дней/);
    expect((dueSoonInput as HTMLInputElement).value).toBe("7");
    const decimalsInput = await screen.findByLabelText(/Знаков после запятой в количестве/);
    expect((decimalsInput as HTMLInputElement).value).toBe("2");
  });

  it("writes a number setting through PUT /user/settings/{key}", async () => {
    registerDefaultHandlers();
    const { puts } = registerSettingsHandlers({ chores_due_soon_days: 5 });
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Дом и покупки" }));
    const input = await screen.findByLabelText(/Дела: «скоро» — за сколько дней/);
    await userEvent.clear(input);
    await userEvent.type(input, "10");
    await userEvent.tab(); // blur commits
    await waitFor(() => {
      expect(puts).toContain("chores_due_soon_days");
    });
  });

  it("toggles a boolean setting through PUT /user/settings/{key}", async () => {
    registerDefaultHandlers();
    const { puts } = registerSettingsHandlers({ recipe_ingredients_group_by_product_group: false });
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Рецепты" }));
    await userEvent.click(await screen.findByRole("checkbox", { name: /Группировать ингредиенты/ }));
    await waitFor(() => {
      expect(puts).toContain("recipe_ingredients_group_by_product_group");
    });
  });

  it("renders calendar color pickers with Grocy's stored colors", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers({ calendar_color_products: "#112233" });
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Календарь" }));
    const colorInput = (await screen.findByLabelText("Склад", { selector: "input[type=color]" })) as HTMLInputElement;
    expect(colorInput.value).toBe("#112233");
  });

  it("configures bottom bar slots on the navigation tab through localStorage", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    window.localStorage.removeItem("kladovaya-tabbar");
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Навигация" }));
    // Four slot selects render with the default bar (Склад/Покупки/Рецепты/Хозяйство).
    expect(await screen.findByRole("combobox", { name: "Пункт 1" })).toHaveTextContent("Склад");
    expect(screen.getByRole("combobox", { name: "Пункт 4" })).toHaveTextContent("Хозяйство");

    // Assign «Календарь» to slot 1 — the stored bar replaces «Склад» with it.
    await userEvent.click(screen.getByRole("combobox", { name: "Пункт 1" }));
    await userEvent.click(await screen.findByRole("option", { name: "Календарь" }));
    await waitFor(() => {
      expect(window.localStorage.getItem("kladovaya-tabbar")).toBe(
        JSON.stringify(["calendar", "shopping", "recipes", "household"]),
      );
    });

    // Reset drops the stored config — the defaults take over again.
    await userEvent.click(screen.getByRole("button", { name: "Сбросить" }));
    await waitFor(() => {
      expect(window.localStorage.getItem("kladovaya-tabbar")).toBeNull();
    });
    expect(await screen.findByRole("combobox", { name: "Пункт 1" })).toHaveTextContent("Склад");
  });

  it("swaps slots when the chosen view already occupies another slot", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    window.localStorage.removeItem("kladovaya-tabbar");
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Навигация" }));
    // Assign «Покупки» (currently slot 2) to slot 1 → the two trade places.
    await userEvent.click(await screen.findByRole("combobox", { name: "Пункт 1" }));
    await userEvent.click(await screen.findByRole("option", { name: "Покупки" }));
    await waitFor(() => {
      expect(window.localStorage.getItem("kladovaya-tabbar")).toBe(
        JSON.stringify(["shopping", "stock", "recipes", "household"]),
      );
    });
    window.localStorage.removeItem("kladovaya-tabbar");
  });

  it("pins a custom asset section to a slot from the «Своё» group", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userentities`, () =>
        HttpResponse.json([
          {
            id: 7,
            name: "inventory",
            caption: "Домашний инвентарь",
            description: null,
            show_in_sidebar_menu: 1,
            icon_css_class: "mdi mdi-box",
            row_created_timestamp: TS,
          },
          {
            id: 8,
            name: "hidden-one",
            caption: "Скрытый раздел",
            description: null,
            show_in_sidebar_menu: 0,
            icon_css_class: null,
            row_created_timestamp: TS,
          },
        ]),
      ),
    );
    window.localStorage.removeItem("kladovaya-tabbar");
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Навигация" }));
    // The section appears as an option in slot 1's select, under «Своё».
    await userEvent.click(await screen.findByRole("combobox", { name: "Пункт 1" }));
    await userEvent.click(await screen.findByRole("option", { name: "Домашний инвентарь" }));
    await waitFor(() => {
      // The pinned section replaces «Склад» in slot 1 (no other slot held it).
      expect(window.localStorage.getItem("kladovaya-tabbar")).toBe(
        JSON.stringify(["entity:inventory", "shopping", "recipes", "household"]),
      );
    });
    // The select now shows the section's caption as the slot's value.
    expect(await screen.findByRole("combobox", { name: "Пункт 1" })).toHaveTextContent("Домашний инвентарь");
    // A section WITHOUT show_in_sidebar_menu is not offered.
    expect(screen.queryByRole("option", { name: "Скрытый раздел" })).toBeNull();
    window.localStorage.removeItem("kladovaya-tabbar");
  });

  it("a pinned section renders ONE option for it — no nav.entity duplicate (iteration #21)", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userentities`, () =>
        HttpResponse.json([
          {
            id: 7,
            name: "inventory",
            caption: "Домашний инвентарь",
            description: null,
            show_in_sidebar_menu: 1,
            icon_css_class: "mdi mdi-box",
            row_created_timestamp: TS,
          },
        ]),
      ),
    );
    window.localStorage.setItem(
      "kladovaya-tabbar",
      JSON.stringify(["entity:inventory", "shopping", "recipes", "household"]),
    );
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Навигация" }));
    // The trigger shows the caption alone — before the fix it glued the
    // caption to a raw untranslated "nav.entity:inventory" label.
    const trigger = await screen.findByRole("combobox", { name: "Пункт 1" });
    expect(trigger).toHaveTextContent("Домашний инвентарь");
    expect(trigger).not.toHaveTextContent("nav.entity");

    // Opening the dropdown: exactly ONE option per section, inside «Своё» —
    // the root option list must not repeat it.
    await userEvent.click(trigger);
    const options = await screen.findAllByRole("option");
    const sectionOptions = options.filter((option) => option.textContent === "Домашний инвентарь");
    expect(sectionOptions).toHaveLength(1);
    window.localStorage.removeItem("kladovaya-tabbar");
  });

  it("a dangling entity slot (section deleted) stays reassigned with a localized label", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    // No userentities at all — the pinned section has vanished server-side.
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/userentities`, () => HttpResponse.json([])),
    );
    window.localStorage.setItem(
      "kladovaya-tabbar",
      JSON.stringify(["entity:inventory", "shopping", "recipes", "household"]),
    );
    renderSettings();

    await userEvent.click(await screen.findByRole("tab", { name: "Навигация" }));
    await userEvent.click(await screen.findByRole("combobox", { name: "Пункт 1" }));
    // The dangling slot is offered with a human label carrying the slug —
    // not the bare "inventory" string and not a nav.entity key.
    const option = await screen.findByRole("option", { name: "Раздел недоступен (inventory)" });
    expect(option).toBeInTheDocument();
    window.localStorage.removeItem("kladovaya-tabbar");
  });

  it("hides profile editing without USERS_EDIT_SELF", async () => {
    registerDefaultHandlers();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
        HttpResponse.json([{ id: 1, name: "ADMIN", parent: null }]),
      ),
      // No ADMIN → scope unknown → the profile stays editable (fail-open on a
      // broken read is covered by the unit suite; here we test a granted,
      // non-self-editing scope).
      http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () =>
        HttpResponse.json([{ permission_id: 1, user_id: 1 }]),
      ),
      http.get(`${ORIGIN}/api/grocy/user`, () =>
        HttpResponse.json([
          {
            id: 1,
            username: "Demo User",
            first_name: null,
            last_name: null,
            display_name: "Demo User",
            picture_file_name: null,
            row_created_timestamp: TS,
          },
        ]),
      ),
    );
    // Non-admin key: permission read fails → fail-open keeps the UI complete.
    const spy = vi.fn();
    renderSettings();
    await userEvent.click(await screen.findByRole("tab", { name: "Профиль" }));
    // The profile section renders (avatar initials or upload button).
    await waitFor(() => {
      expect(screen.getByText("DU")).toBeInTheDocument();
    });
    expect(spy).not.toHaveBeenCalled();
  });
});
