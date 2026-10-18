import { HttpResponse, http } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { GrocyApiError, grocyRequest } from "@/lib/grocy/client";
import { server } from "../msw-server";

const ORIGIN = "http://localhost:3000";

afterEach(() => {
  server.resetHandlers();
});

describe("grocyRequest", () => {
  it("validates a successful JSON response with the schema", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/system/info`, () =>
        HttpResponse.json({ grocy_version: { Version: "4.7.1" } }),
      ),
    );
    const result = await grocyRequest(["system", "info"], z.object({ grocy_version: z.object({ Version: z.string() }) }));
    expect(result.grocy_version.Version).toBe("4.7.1");
  });

  it("maps BFF error bodies to stable codes", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () =>
        HttpResponse.json({ error: { code: "no_connection", message: "Grocy connection is not configured" } }, { status: 503 }),
      ),
    );
    await expect(grocyRequest(["stock"], z.array(z.unknown()))).rejects.toMatchObject({
      code: "no_connection",
      status: 503,
    });
  });

  it("surfaces Grocy error_message with the request status", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/objects/ghost`, () =>
        HttpResponse.json({ error_message: "Entity does not exist or is not exposed" }, { status: 400 }),
      ),
    );
    const error = await grocyRequest(["objects", "ghost"], z.array(z.unknown())).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GrocyApiError);
    const apiError = error as GrocyApiError;
    expect(apiError.code).toBe("bad_request");
    expect(apiError.serverMessage).toContain("Entity does not exist");
  });

  it("fails with invalid_data on schema mismatch", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.json([{ product_id: "not-a-number" }])),
    );
    const error = await grocyRequest(["stock"], z.array(z.object({ product_id: z.number() }))).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GrocyApiError);
    expect((error as GrocyApiError).code).toBe("invalid_data");
  });

  it("accepts 204 no-content with an undefined schema", async () => {
    server.use(http.post(`${ORIGIN}/api/grocy/stock/transactions/abc/undo`, () => new HttpResponse(null, { status: 204 })));
    await expect(grocyRequest(["stock", "transactions", "abc", "undo"], z.undefined(), { method: "POST" })).resolves.toBeUndefined();
  });

  it("always sends a JSON content-type and body on POST (Grocy rejects otherwise)", async () => {
    let contentType: string | null = null;
    let body = "";
    server.use(
      http.post(`${ORIGIN}/api/grocy/tasks/1/complete`, async ({ request }) => {
        contentType = request.headers.get("content-type");
        body = await request.text();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await grocyRequest(["tasks", "1", "complete"], z.undefined(), { method: "POST" });
    expect(contentType).toBe("application/json");
    expect(body).toBe("{}");
  });

  it("maps network failures to the network code", async () => {
    server.use(
      http.get(`${ORIGIN}/api/grocy/stock`, () => HttpResponse.error()),
    );
    const error = await grocyRequest(["stock"], z.array(z.unknown())).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(GrocyApiError);
    expect((error as GrocyApiError).code).toBe("network");
  });

  it("coerces string created_object_id (Grocy serializes ids as JSON strings, verified live)", async () => {
    server.use(
      http.post(`${ORIGIN}/api/grocy/objects/recipes_pos`, () =>
        HttpResponse.json({ created_object_id: "46" }),
      ),
    );
    const created = await grocyRequest(
      ["objects", "recipes_pos"],
      z.object({ created_object_id: z.coerce.number().int().positive() }),
      { method: "POST", body: { recipe_id: 1, product_id: 2, amount: 1, qu_id: 3 } },
    );
    expect(created.created_object_id).toBe(46);
    expect(Number.isInteger(created.created_object_id)).toBe(true);
  });
});
