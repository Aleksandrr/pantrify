import { http, HttpResponse } from "msw";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { LoginScreen } from "@/modules/connection/login-screen";
import { server } from "../msw-server";

/**
 * Login screen (iteration #53): the gate in front of the app. Mode "url+key"
 * asks for the server and the key; mode "key" pins the env server and asks
 * for the per-user key only. A successful POST /api/connection refreshes the
 * route so the server-side gate swaps the screen for the app shell.
 */

const ORIGIN = "http://localhost:3000";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

interface PostedLogin {
  url: string;
  apiKey?: string;
}

let posted: PostedLogin[] = [];

function loginHandler(status: number, body: Record<string, unknown>) {
  return http.post(`${ORIGIN}/api/connection`, async ({ request }) => {
    posted.push((await request.json()) as PostedLogin);
    return HttpResponse.json(body, { status });
  });
}

function renderLogin(mode: "url+key" | "key", envUrl: string | null) {
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}>
        <LoginScreen mode={mode} envUrl={envUrl} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  posted = [];
  refreshMock.mockReset();
});

describe("LoginScreen (integration, MSW)", () => {
  it("url+key mode: asks for the server address and the key, offers the demo preset", () => {
    server.use(loginHandler(200, { connected: true, source: "cookie" }));
    renderLogin("url+key", null);

    expect(screen.getByLabelText("Адрес сервера Grocy")).toBeInTheDocument();
    expect(screen.getByLabelText("Ключ API")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Войти" })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Демо Grocy/ })).toBeInTheDocument();
    // no env server pinned -> no read-only server line
    expect(screen.queryByText("https://grocy.example.com")).not.toBeInTheDocument();
  });

  it("key mode: no address input and no server line — only the key field", () => {
    server.use(loginHandler(200, { connected: true, source: "cookie" }));
    renderLogin("key", "https://grocy.example.com");

    expect(screen.queryByLabelText("Адрес сервера Grocy")).not.toBeInTheDocument();
    // iteration #55: the pinned env server is not rendered on the form
    expect(screen.queryByText("https://grocy.example.com")).not.toBeInTheDocument();
    expect(screen.queryByText("Сервер Grocy")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ключ API")).toBeInTheDocument();
    // the deployer fixed the server: the demo preset makes no sense here
    expect(screen.queryByRole("button", { name: /Демо Grocy/ })).not.toBeInTheDocument();
  });

  it("successful login POSTs url+key and refreshes the route", async () => {
    server.use(loginHandler(200, { connected: true, baseUrl: "https://grocy.example.com", source: "cookie", hasKey: true }));
    renderLogin("url+key", null);

    await userEvent.type(screen.getByLabelText("Адрес сервера Grocy"), "https://grocy.example.com");
    await userEvent.type(screen.getByLabelText("Ключ API"), "user-key-42");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(posted).toEqual([{ url: "https://grocy.example.com", apiKey: "user-key-42" }]);
  });

  it("key mode submits the pinned env url with the per-user key", async () => {
    server.use(loginHandler(200, { connected: true, baseUrl: "https://grocy.example.com", source: "cookie", hasKey: true }));
    renderLogin("key", "https://grocy.example.com");

    await userEvent.type(screen.getByLabelText("Ключ API"), "second-user-key");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(posted).toEqual([{ url: "https://grocy.example.com", apiKey: "second-user-key" }]);
  });

  it("rejected key: 401 shows the unauthorized error, no refresh, no session", async () => {
    server.use(loginHandler(401, { error: { code: "unauthorized", message: "API key rejected" } }));
    renderLogin("key", "https://grocy.example.com");

    await userEvent.type(screen.getByLabelText("Ключ API"), "wrong-key");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Ключ API отклонён сервером Grocy");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("unreachable server: 502 maps to the network error", async () => {
    server.use(loginHandler(502, { error: { code: "network", message: "Grocy server unreachable" } }));
    renderLogin("key", "https://grocy.example.com");

    await userEvent.type(screen.getByLabelText("Ключ API"), "some-key");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось связаться с сервером Grocy");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("403 forbidden_origin: says the origin check rejected the request, NOT 'server unreachable' (iteration #57)", async () => {
    server.use(loginHandler(403, { error: { code: "forbidden_origin", message: "Cross-site request rejected" } }));
    renderLogin("key", "https://grocy.example.com");

    await userEvent.type(screen.getByLabelText("Ключ API"), "user-key");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    // The real cause: reverse proxy not forwarding Host — must be named, not
    // disguised as an unreachable Grocy server.
    expect(await screen.findByRole("alert")).toHaveTextContent("проверкой безопасности (Origin)");
    expect(screen.getByRole("alert")).toHaveTextContent("proxy_set_header Host");
    expect(screen.queryByText("Не удалось связаться с сервером Grocy")).not.toBeInTheDocument();
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("403 demo_mode: login disabled message, not a network error", async () => {
    server.use(loginHandler(403, { error: { code: "demo_mode", message: "Demo mode is enabled: login is disabled" } }));
    renderLogin("key", "https://grocy.example.com");

    await userEvent.type(screen.getByLabelText("Ключ API"), "user-key");
    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Демо-режим: вход отключён");
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("empty address in url+key mode: inline validation, nothing sent", async () => {
    server.use(loginHandler(200, { connected: true, source: "cookie" }));
    renderLogin("url+key", null);

    await userEvent.click(screen.getByRole("button", { name: "Войти" }));

    expect(await screen.findByText("Введите корректный http(s) адрес")).toBeInTheDocument();
    expect(posted).toEqual([]);
    expect(refreshMock).not.toHaveBeenCalled();
  });

  it("demo preset connects to demo.grocy.info without a key", async () => {
    server.use(loginHandler(200, { connected: true, baseUrl: "https://demo.grocy.info", source: "cookie", hasKey: false }));
    renderLogin("url+key", null);

    await userEvent.click(screen.getByRole("button", { name: /Демо Grocy/ }));

    await waitFor(() => expect(refreshMock).toHaveBeenCalledTimes(1));
    expect(posted).toEqual([{ url: "https://demo.grocy.info" }]);
  });

  it("http address warns about the missing TLS", async () => {
    server.use(loginHandler(200, { connected: true, source: "cookie" }));
    renderLogin("url+key", null);

    await userEvent.type(screen.getByLabelText("Адрес сервера Grocy"), "http://192.168.1.10:8080");

    expect(await screen.findByRole("alert")).toHaveTextContent("http без TLS");
    expect(posted).toEqual([]);
  });

  it("key mode with an http env server: NO warning — deployer topology is trusted (iteration #56)", () => {
    server.use(loginHandler(200, { connected: true, source: "cookie" }));
    renderLogin("key", "http://192.168.1.10:8080");

    // TLS ends at the reverse proxy in front of the app; the internal hop
    // to Grocy is plain HTTP by design — end users cannot change it anyway.
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/http без TLS/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Ключ API")).toBeInTheDocument();
  });
});
