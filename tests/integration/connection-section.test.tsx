import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { ConnectionSection } from "@/modules/settings/connection-section";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <ConnectionSection />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ConnectionSection — demo kiosk profile (iteration #54, MSW)", () => {
  it("source=demo: demo-mode notice instead of the connect form, no disconnect button", async () => {
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "https://demo.grocy.info", source: "demo", hasKey: false }),
      ),
    );
    renderSection();

    expect(await screen.findByText(/Демо-режим \(DEMO_MODE=true\)/)).toBeInTheDocument();
    // The connect form is pointless in a kiosk (POST would 403) — it must not render.
    expect(screen.queryByLabelText("Адрес сервера Grocy")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Подключиться" })).not.toBeInTheDocument();
    // Still reports the live connection status line.
    expect(await screen.findByText("Подключено")).toBeInTheDocument();
  });

  it("source=cookie (non-demo): the regular connect form stays available", async () => {
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "https://demo.grocy.info", source: "cookie", hasKey: false }),
      ),
    );
    renderSection();

    expect(await screen.findByLabelText("Адрес сервера Grocy")).toBeInTheDocument();
    expect(screen.queryByText(/Демо-режим/)).not.toBeInTheDocument();
  });
});

describe("ConnectionSection — insecure warning scope (iteration #56, MSW)", () => {
  it("source=env with an http base URL: NO warning — deployer topology is trusted", async () => {
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "http://192.168.1.10:8080", source: "env", hasKey: false }),
      ),
    );
    renderSection();

    expect(await screen.findByText("Подключено")).toBeInTheDocument();
    // TLS ends at the reverse proxy; the internal hop is plain HTTP by design.
    expect(screen.queryByText(/http без TLS/)).not.toBeInTheDocument();
  });

  it("source=cookie with an http base URL: the warning stays — the user's own choice", async () => {
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "http://192.168.1.10:8080", source: "cookie", hasKey: false }),
      ),
    );
    renderSection();

    expect(await screen.findByText(/http без TLS/)).toBeInTheDocument();
  });
});

describe("ConnectionSection — failure reasons by BFF error code (iteration #57, MSW)", () => {
  it("403 forbidden_origin: names the origin check / Host header, not a raw English message", async () => {
    server.use(
      http.get(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ connected: true, baseUrl: "https://grocy.example.com", source: "env", hasKey: false }),
      ),
      http.post(`${ORIGIN}/api/connection`, () =>
        HttpResponse.json({ error: { code: "forbidden_origin", message: "Cross-site request rejected" } }, { status: 403 }),
      ),
    );
    renderSection();

    await userEvent.click(await screen.findByRole("button", { name: "Подключиться" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("проверкой Origin");
    expect(screen.getByRole("alert")).toHaveTextContent("proxy_set_header Host");
    // No raw server internals leak into the UI.
    expect(screen.queryByText(/Cross-site request rejected/)).not.toBeInTheDocument();
  });
});
