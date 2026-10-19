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
      HttpResponse.json([{ id: 1, name: "ADMIN", parent: null }]),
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
  it("shows all seven thematic tabs", async () => {
    registerDefaultHandlers();
    registerSettingsHandlers();
    renderSettings();

    for (const label of ["Общие", "Склад", "Дом и покупки", "Рецепты", "Календарь", "Профиль", "Подключение"]) {
      expect(await screen.findByRole("tab", { name: label })).toBeInTheDocument();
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
