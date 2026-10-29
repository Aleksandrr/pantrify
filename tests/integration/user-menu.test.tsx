import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { ThemeProvider } from "next-themes";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { UserMenuButton } from "@/modules/user/user-menu";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-18 12:00:00";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

beforeEach(() => {
  refreshMock.mockReset();
});

function renderUserMenu(
  onNavigateSettings: () => void = () => undefined,
  onNavigateJournal: () => void = () => undefined,
  compact = false,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <QueryClientProvider client={queryClient}>
          <UserMenuButton
            compact={compact}
            onNavigateSettings={onNavigateSettings}
            onNavigateJournal={onNavigateJournal}
          />
        </QueryClientProvider>
      </ThemeProvider>
    </NextIntlClientProvider>,
  );
}

describe("UserMenuButton (integration, MSW)", () => {
  it("shows the avatar initials and login from GET /user", async () => {
    registerDefaultHandlers(ORIGIN);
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
    );
    renderUserMenu();

    expect(await screen.findByText("DU")).toBeInTheDocument();
    expect(await screen.findByText("Demo User")).toBeInTheDocument();
  });

  it("opens the dropdown and switches the theme", async () => {
    registerDefaultHandlers(ORIGIN);
    server.use(http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])));
    renderUserMenu();

    const trigger = await screen.findByRole("button", { name: "Аккаунт" });
    await userEvent.click(trigger);

    // Theme radio items; the dark option flips the html class via next-themes.
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Тёмная" }));
    await waitFor(() => {
      expect(document.documentElement.className).toContain("dark");
    });

    await userEvent.click(trigger);
    await userEvent.click(await screen.findByRole("menuitemradio", { name: "Светлая" }));
    await waitFor(() => {
      expect(document.documentElement.className).not.toContain("dark");
    });
  });

  it("navigates to settings from the dropdown", async () => {
    registerDefaultHandlers(ORIGIN);
    server.use(http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])));
    const onNavigateSettings = vi.fn();
    renderUserMenu(onNavigateSettings);

    await userEvent.click(await screen.findByRole("button", { name: "Аккаунт" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Настройки" }));
    expect(onNavigateSettings).toHaveBeenCalledTimes(1);
  });

  it("navigates to the operations journal from the dropdown", async () => {
    registerDefaultHandlers(ORIGIN);
    server.use(http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])));
    const onNavigateJournal = vi.fn();
    renderUserMenu(undefined, onNavigateJournal);

    await userEvent.click(await screen.findByRole("button", { name: "Аккаунт" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Журнал" }));
    expect(onNavigateJournal).toHaveBeenCalledTimes(1);
  });

  it("hides Sign out for env-key sessions (headless deploy)", async () => {
    registerDefaultHandlers(ORIGIN); // /api/connection -> source: "env"
    server.use(http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])));
    renderUserMenu();

    await userEvent.click(await screen.findByRole("button", { name: "Аккаунт" }));
    expect(screen.queryByRole("menuitem", { name: "Выйти" })).not.toBeInTheDocument();
  });

  it("Sign out drops the cookie session and refreshes the route (iteration #53)", async () => {
    registerDefaultHandlers(ORIGIN);
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "https://grocy.example.com", source: "cookie", hasKey: true }),
      ),
      http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])),
      http.delete(`${ORIGIN}/api/connection`, () => HttpResponse.json({ connected: false })),
    );
    renderUserMenu();

    await userEvent.click(await screen.findByRole("button", { name: "Аккаунт" }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Выйти" }));

    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
  });
});
