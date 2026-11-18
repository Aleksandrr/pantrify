import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll } from "vitest";
import { server } from "./msw-server";

// MSW leak guard (#70): an unmatched HTTP request must FAIL loudly instead of
// silently escaping to the real network — the stock-overview suite carried
// exactly such a leak (user/settings) for months, masked by the always-running
// dev server on :3000 and only surfacing when no server listened.
// NB: msw 3.0.4 replaced `onUnhandledRequest` with the unified
// `onUnhandledFrame` (covers requests AND WebSocket frames): HTTP frames get
// the strict "error" policy; ws frames keep the historical "bypass" (the
// happy-dom WS noise an earlier iteration silenced).
beforeAll(() =>
  server.listen({
    onUnhandledFrame({ frame, defaults }) {
      if (frame.protocol === "ws") return;
      defaults.error();
    },
  }),
);
afterEach(() => {
  cleanup();
  server.resetHandlers();
});
afterAll(() => server.close());
