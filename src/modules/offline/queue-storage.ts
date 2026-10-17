import { type QueueItem, queueItemSchema } from "./queue-types";

/** Storage seam for the offline queue: IndexedDB in the app, in-memory in tests. */

export interface QueueStore {
  getAll(): Promise<QueueItem[]>;
  put(item: QueueItem): Promise<void>;
  delete(id: string): Promise<void>;
}

const DB_NAME = "pantrify-offline";
const DB_VERSION = 1;
const STORE = "mutation-queue";

function requestAsPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

/** IndexedDB-backed store; drops corrupted rows defensively on read. */
export function createIdbQueueStore(): QueueStore | null {
  if (typeof indexedDB === "undefined") return null;

  const openDb = (): Promise<IDBDatabase> =>
    new Promise((resolve, reject) => {
      const open = indexedDB.open(DB_NAME, DB_VERSION);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains(STORE)) {
          open.result.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error ?? new Error("IndexedDB open failed"));
    });

  const withStore = async (mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest): Promise<unknown> => {
    const db = await openDb();
    try {
      const tx = db.transaction(STORE, mode);
      return await requestAsPromise(run(tx.objectStore(STORE)));
    } finally {
      db.close();
    }
  };

  return {
    async getAll(): Promise<QueueItem[]> {
      const rows = (await withStore("readonly", (store) => store.getAll())) as unknown[];
      const items: QueueItem[] = [];
      for (const row of rows) {
        const parsed = queueItemSchema.safeParse(row);
        if (parsed.success) items.push(parsed.data);
      }
      return items;
    },
    async put(item: QueueItem): Promise<void> {
      await withStore("readwrite", (store) => store.put(item));
    },
    async delete(id: string): Promise<void> {
      await withStore("readwrite", (store) => store.delete(id));
    },
  };
}

/** Fallback (and test) store — nothing persists, nothing is lost to corruption. */
export function createMemoryQueueStore(): QueueStore {
  const items = new Map<string, QueueItem>();
  return {
    async getAll(): Promise<QueueItem[]> {
      return [...items.values()].sort((a, b) => a.createdAt - b.createdAt);
    },
    async put(item: QueueItem): Promise<void> {
      items.set(item.id, item);
    },
    async delete(id: string): Promise<void> {
      items.delete(id);
    },
  };
}

let store: QueueStore | null = null;

/** Lazily-created process-wide store (IndexedDB when available). */
export function getQueueStore(): QueueStore {
  if (store === null) {
    store = createIdbQueueStore() ?? createMemoryQueueStore();
  }
  return store;
}

/** Test seam: inject an in-memory store; pass null to restore the default. */
export function overrideQueueStore(replacement: QueueStore | null): void {
  store = replacement;
}
