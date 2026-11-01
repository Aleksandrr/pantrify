import { http, HttpResponse } from "msw";
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetPermissionsLatch, usePermissions } from "@/modules/user/use-permissions";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

/**
 * Iteration #59 — the 403 latch of usePermissions. Grocy answers 403 on
 * /users/{id}/permissions for non-admin API keys; the scope then fails open.
 * The latch guarantees the failed probe is issued AT MOST ONCE per page
 * load: the broad ["grocy"] invalidation after mutations and the focus
 * refetches must not re-fire it (the user's console showed dozens of red
 * 403 lines per session).
 */

let permissionHits = 0;

function PermissionsProbe() {
  const { scope, can } = usePermissions();
  return (
    <div>
      <span data-testid="scope">{scope.status}</span>
      <span data-testid="can-edit">{String(can("MASTER_DATA_EDIT"))}</span>
    </div>
  );
}

function renderProbe() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <PermissionsProbe />
    </QueryClientProvider>,
  );
  return queryClient;
}

beforeEach(() => {
  permissionHits = 0;
  resetPermissionsLatch();
  server.use(
    http.get(`${ORIGIN}/api/connection`, () =>
      HttpResponse.json({ connected: true, baseUrl: "https://demo.grocy.info", source: "env", hasKey: true }),
    ),
    http.get(`${ORIGIN}/api/grocy/user`, () =>
      HttpResponse.json({
        id: 1,
        username: "demo",
        first_name: null,
        last_name: null,
        display_name: "Demo",
        picture_file_name: null,
        row_created_timestamp: "2026-10-01 10:00:00",
      }),
    ),
    http.get(`${ORIGIN}/api/grocy/objects/permission_hierarchy`, () =>
      HttpResponse.json([{ id: 1, name: "ADMIN", parent: null }]),
    ),
    http.get(`${ORIGIN}/api/grocy/users/1/permissions`, () => {
      permissionHits += 1;
      return HttpResponse.json({ error_message: "not allowed" }, { status: 403 });
    }),
  );
});

afterEach(() => {
  resetPermissionsLatch();
});

describe("usePermissions — 403 latch (iteration #59, MSW)", () => {
  it("a 403 on /users/{id}/permissions fails open exactly once, then the latch suppresses refetches", async () => {
    const queryClient = renderProbe();

    // Wait for the doomed probe itself (the scope reads "unknown" both
    // before the connection resolves and after the null sentinel — the
    // network counter is the honest signal).
    await waitFor(() => expect(permissionHits).toBe(1));
    await waitFor(() => expect(screen.getByTestId("scope").textContent).toBe("unknown"));
    expect(screen.getByTestId("can-edit").textContent).toBe("true");

    // The mutation amplifier: two broad invalidations of the grocy tree —
    // before the latch each one re-fired the doomed request.
    for (let round = 0; round < 2; round += 1) {
      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: ["grocy"] });
      });
    }
    await waitFor(() => expect(screen.getByTestId("scope").textContent).toBe("unknown"));
    expect(screen.getByTestId("can-edit").textContent).toBe("true");
    expect(permissionHits).toBe(1);
  });

  it("resetPermissionsLatch re-arms the probe (a fresh connection deserves a retry)", async () => {
    const queryClient = renderProbe();
    await waitFor(() => expect(permissionHits).toBe(1));
    await waitFor(() => expect(screen.getByTestId("scope").textContent).toBe("unknown"));

    resetPermissionsLatch();
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["grocy"] });
    });

    await waitFor(() => expect(permissionHits).toBe(2));
    await waitFor(() => expect(screen.getByTestId("scope").textContent).toBe("unknown"));
    expect(screen.getByTestId("can-edit").textContent).toBe("true");
  });
});
