import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClientProvider } from "@tanstack/react-query";
import { NextIntlClientProvider } from "next-intl";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppMessages } from "@/i18n/server";
import ru from "@/i18n/messages/ru";
import { createQueryClient } from "@/lib/query-client";
import { useSetShoppingItemDone } from "@/modules/shopping/use-shopping";
import { createMemoryQueueStore, overrideQueueStore, type QueueStore } from "@/modules/offline/queue-storage";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

/**
 * Regression (iteration #2): with React Query's default networkMode "online"
 * a mutate() while offline is PAUSED before its mutationFn runs — the offline
 * queue seam never sees the operation, the control stays disabled and nothing
 * is queued. The production QueryClient (src/lib/query-client.ts) must run
 * mutations offlineFirst so the seam can enqueue them instead.
 */

let store: QueueStore;
let navigatorOnlineDescriptor: PropertyDescriptor | undefined;

function setNavigatorOnline(value: boolean) {
  Object.defineProperty(window.navigator, "onLine", {
    configurable: true,
    get: () => value,
  });
}

beforeEach(() => {
  store = createMemoryQueueStore();
  overrideQueueStore(store);
});

afterEach(() => {
  server.resetHandlers();
  onlineManager.setOnline(true);
  if (navigatorOnlineDescriptor !== undefined) {
    Object.defineProperty(window.navigator, "onLine", navigatorOnlineDescriptor);
  }
});

function Harness({ onOutcome }: { onOutcome: (status: string) => void }) {
  const setDone = useSetShoppingItemDone();
  return (
    <button
      type="button"
      onClick={() =>
        setDone.mutate(
          { row: { itemId: 7, listId: 1, productId: 3, note: null, productName: "Cookies" }, done: true },
          { onSuccess: (res) => onOutcome(res.status), onError: () => onOutcome("error") },
        )
      }
    >
      toggle
    </button>
  );
}

describe("offline mutations through the production QueryClient", () => {
  it("enqueues instead of pausing when navigator.onLine is false", async () => {
    navigatorOnlineDescriptor = Object.getOwnPropertyDescriptor(window.navigator, "onLine");
    setNavigatorOnline(false);
    onlineManager.setOnline(false);

    const put = vi.fn();
    server.use(
      http.put(`${ORIGIN}/api/grocy/objects/shopping_list/:id`, () => {
        put();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    let outcome = "";
    const queryClient = createQueryClient();
    render(
      <NextIntlClientProvider locale="ru" messages={ru satisfies AppMessages}>
        <QueryClientProvider client={queryClient}>
          <Harness onOutcome={(status) => (outcome = status)} />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "toggle" }));

    // The mutation must settle as queued — not hang pending forever.
    await waitFor(() => expect(outcome).toBe("queued"), { timeout: 2000 });

    // The operation is in the offline queue…
    const queued = await store.getAll();
    expect(queued).toHaveLength(1);
    expect(queued[0]?.op.kind).toBe("shopping.setDone");
    // …and never hit the wire.
    expect(put).not.toHaveBeenCalled();

    // The control does not stay locked: no mutation left in flight.
    await waitFor(() => expect(queryClient.isMutating()).toBe(0));
  });
});
