import { http, HttpResponse } from "msw";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { CheckoutDialog } from "@/modules/shopping/shopping-dialogs";
import type { ShoppingItemView } from "@/modules/shopping/shopping-logic";
import { server } from "../msw-server";
import { registerDefaultHandlers } from "../msw-server";

const ORIGIN = "http://localhost:3000";
const TS = "2026-10-21 12:00:00";

/** «Оформить покупку» (iteration #23): the amount/price columns carry visible
 *  labels — before, the two number inputs had only aria-labels and looked
 *  unlabeled to the eye (user feedback). */

const items: ShoppingItemView[] = [
  {
    itemId: 1,
    productId: 10,
    name: "Молоко",
    amount: 2,
    quId: 1,
    note: null,
    done: false,
    productIdList: [10],
  } as unknown as ShoppingItemView,
];

function renderCheckout() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
      <QueryClientProvider client={queryClient}>
        <CheckoutDialog listId={1} items={items} products={[]} onClose={() => undefined} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("CheckoutDialog column labels", () => {
  it("shows the Позиция/Кол-во/Цена header row above the items", () => {
    registerDefaultHandlers();
    server.use(
      http.get(`${ORIGIN}/api/grocy/user`, () => HttpResponse.json([])),
      http.get(`${ORIGIN}/api/grocy/user/settings`, () => HttpResponse.json({})),
    );
    renderCheckout();
    expect(screen.getByText("Позиция")).toBeInTheDocument();
    expect(screen.getByText("Кол-во")).toBeInTheDocument();
    expect(screen.getByText("Цена")).toBeInTheDocument();
    // The row itself still renders with its number inputs.
    expect(screen.getByText("Молоко")).toBeInTheDocument();
  });
});
