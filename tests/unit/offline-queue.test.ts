import { afterEach, describe, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { GrocyApiError } from "@/lib/grocy/client";
import { server } from "../msw-server";
import { executeQueueOp, isRetryableNetworkError } from "@/modules/offline/queue-registry";
import { createMemoryQueueStore } from "@/modules/offline/queue-storage";
import { syncQueue, type QueueExecutors } from "@/modules/offline/queue-sync";
import { queueItemSchema, queueOpSchema, type QueueItem } from "@/modules/offline/queue-types";

const ORIGIN = "http://localhost:3000";

function item(overrides: Partial<QueueItem> & Pick<QueueItem, "op">): QueueItem {
  return queueItemSchema.parse({
    id: crypto.randomUUID(),
    createdAt: Date.now(),
    productName: "Cookies",
    attempts: 0,
    lastError: null,
    ...overrides,
  });
}

function executors(log: string[], failures: Partial<Record<string, unknown>> = {}): QueueExecutors {
  return {
    execute: async (op) => {
      log.push(op.kind);
      const failure = failures[op.kind];
      if (failure !== undefined) throw failure;
    },
    isNetworkError: (error) => isRetryableNetworkError(error),
  };
}

afterEach(() => {
  server.resetHandlers();
});

describe("offline queue sync engine", () => {
  it("syncs items FIFO and removes them on success", async () => {
    const store = createMemoryQueueStore();
    const first = item({ op: { kind: "shopping.clearDone", listId: 1 } });
    const second = item({ op: { kind: "shopping.addMissing", listId: 1 } });
    // Deliberately inserted out of order — createdAt decides FIFO.
    await store.put(second);
    await store.put({ ...first, createdAt: first.createdAt - 10 });

    const log: string[] = [];
    const outcome = await syncQueue(store, executors(log));

    expect(log).toEqual(["shopping.clearDone", "shopping.addMissing"]);
    expect(outcome).toEqual({ synced: 2, failed: 0, discarded: 0, stoppedOffline: false });
    expect(await store.getAll()).toHaveLength(0);
  });

  it("keeps server-rejected items with attempts/lastError and continues the pass", async () => {
    const store = createMemoryQueueStore();
    const rejected = item({ op: { kind: "shopping.addMissing", listId: 1 } });
    const ok = item({ op: { kind: "shopping.clearDone", listId: 1 } });
    await store.put({ ...rejected, createdAt: 1 });
    await store.put({ ...ok, createdAt: 2 });

    const log: string[] = [];
    const outcome = await syncQueue(
      store,
      executors(log, { "shopping.addMissing": new GrocyApiError("server", "Grocy API error (500)", 500) }),
    );

    expect(outcome).toEqual({ synced: 1, failed: 1, discarded: 0, stoppedOffline: false });
    expect(log).toEqual(["shopping.addMissing", "shopping.clearDone"]);
    const remaining = await store.getAll();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.attempts).toBe(1);
    expect(remaining[0]?.lastError).toContain("500");
  });

  it("stops the pass on a network error, keeping remaining items queued", async () => {
    const store = createMemoryQueueStore();
    await store.put(item({ op: { kind: "shopping.clearDone", listId: 1 }, createdAt: 1, id: "a" }));
    await store.put(item({ op: { kind: "shopping.addMissing", listId: 1 }, createdAt: 2, id: "b" }));

    const log: string[] = [];
    const outcome = await syncQueue(
      store,
      executors(log, { "shopping.clearDone": new GrocyApiError("network", "Network request failed", 0) }),
    );

    expect(outcome).toEqual({ synced: 0, failed: 0, discarded: 0, stoppedOffline: true });
    expect(log).toEqual(["shopping.clearDone"]);
    expect(await store.getAll()).toHaveLength(2);
  });

  it("discards corrupted rows defensively", async () => {
    const store = createMemoryQueueStore();
    await store.put(item({ op: { kind: "shopping.clearDone", listId: 1 } }));
    // Simulate a corrupted row: unknown op kind fails the boundary schema.
    await (store as unknown as { put(raw: unknown): Promise<void> }).put({
      id: "broken",
      createdAt: 999,
      op: { kind: "time.travel", listId: 1 },
      productName: null,
      attempts: 0,
      lastError: null,
    });

    const outcome = await syncQueue(store, executors([]));
    expect(outcome.discarded).toBe(1);
    expect(outcome.synced).toBe(1);
    expect(await store.getAll()).toHaveLength(0);
  });

  it("queueOpSchema rejects unknown kinds and bad payloads", () => {
    expect(queueOpSchema.safeParse({ kind: "nope" }).success).toBe(false);
    expect(
      queueOpSchema.safeParse({ kind: "shopping.add", listId: 1, productId: 3, amount: -1, quId: null, note: null }).success,
    ).toBe(false);
    expect(
      queueOpSchema.safeParse({ kind: "shopping.setDone", listId: 1, productId: 3, note: null, done: "yes" }).success,
    ).toBe(false);
  });
});

describe("isRetryableNetworkError", () => {
  it("treats network and timeout codes as retryable, everything else as not", () => {
    expect(isRetryableNetworkError(new GrocyApiError("network", "x", 0))).toBe(true);
    expect(isRetryableNetworkError(new GrocyApiError("timeout", "x", 504))).toBe(true);
    expect(isRetryableNetworkError(new GrocyApiError("server", "x", 500))).toBe(false);
    expect(isRetryableNetworkError(new Error("x"))).toBe(false);
    expect(isRetryableNetworkError(null)).toBe(false);
  });
});

describe("executeQueueOp shopping resolution (MSW)", () => {
  it("resolves the row via GET and PUTs done=1", async () => {
    const put = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () =>
        HttpResponse.json([
          { id: 7, shopping_list_id: 1, product_id: 3, note: null, amount: 2, qu_id: 3, done: 0, row_created_timestamp: "2026-10-17 00:50:09" },
        ]),
      ),
      http.put(`${ORIGIN}/api/grocy/objects/shopping_list/7`, () => {
        put();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await executeQueueOp({ kind: "shopping.setDone", listId: 1, productId: 3, note: null, done: true });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("treats a missing row as success (idempotent, no DELETE)", async () => {
    const del = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.delete(`${ORIGIN}/api/grocy/objects/shopping_list/:id`, () => {
        del();
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await executeQueueOp({ kind: "shopping.remove", listId: 1, productId: 42, note: null });
    expect(del).not.toHaveBeenCalled();
  });

  it("creates a new row when shopping.add finds no matching row", async () => {
    const post = vi.fn();
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/shopping_list`, () => HttpResponse.json([])),
      http.post(`${ORIGIN}/api/grocy/objects/shopping_list`, () => {
        post();
        return HttpResponse.json({ created_object_id: 99 });
      }),
    );

    await executeQueueOp({ kind: "shopping.add", listId: 1, productId: 3, amount: 2, quId: 3, note: null });
    expect(post).toHaveBeenCalledTimes(1);
  });
});
