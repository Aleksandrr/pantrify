import { QueryClient } from "@tanstack/react-query";

/**
 * Production QueryClient factory (single source of truth for query defaults).
 *
 * Mutations run `networkMode: "offlineFirst"` — they must reach their
 * mutationFn even while navigator.onLine is false, because the offline queue
 * seam (use-offline-queue) decides between direct execution and enqueueing
 * inside the mutationFn. React Query's default 'online' would pause the
 * mutation before it starts, freezing the UI control with nothing queued.
 */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (failureCount, error) => {
          if (error instanceof Error && "code" in error) {
            const code = (error as { code: string }).code;
            if (code === "unauthorized" || code === "no_connection" || code === "invalid_data") {
              return false;
            }
          }
          return failureCount < 2;
        },
        refetchOnWindowFocus: true,
      },
      mutations: {
        networkMode: "offlineFirst",
      },
    },
  });
}
