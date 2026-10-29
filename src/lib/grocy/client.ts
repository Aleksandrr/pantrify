import { z } from "zod";

/**
 * Typed client for the Grocy REST API, talking to the same-origin BFF proxy
 * (`/api/grocy/*`). Every response is validated with a zod schema at this
 * boundary (RULES.md 3.3); failures raise GrocyApiError with a stable code.
 */

export type GrocyErrorCode =
  | "network"
  | "timeout"
  | "unauthorized"
  | "no_connection"
  | "not_found"
  | "bad_request"
  | "validation"
  | "server"
  | "invalid_data"
  // Connection-flow codes (iteration #57): POST /api/connection rejects
  // with these before/around the probe; the UI needs them to tell a CSRF
  // gate rejection apart from an actually unreachable Grocy server.
  | "forbidden_origin"
  | "forbidden_target"
  | "demo_mode"
  | "rate_limited"
  | "server_not_configured"
  | "invalid_url";

export class GrocyApiError extends Error {
  readonly code: GrocyErrorCode;
  readonly status: number;
  readonly serverMessage: string | null;

  constructor(code: GrocyErrorCode, message: string, status: number, serverMessage?: string | null) {
    super(message);
    this.name = "GrocyApiError";
    this.code = code;
    this.status = status;
    this.serverMessage = serverMessage ?? null;
  }
}

export interface GrocyRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  /** Array values are appended as repeated keys (Grocy's `query[]` filters). */
  query?: Record<string, string | number | boolean | undefined | readonly string[]>;
  body?: unknown;
}

const BFF_ERROR_STATUS_MAP: Record<string, { status: number; code: GrocyErrorCode }> = {
  no_connection: { status: 503, code: "no_connection" },
  network: { status: 502, code: "network" },
  timeout: { status: 504, code: "timeout" },
  too_large: { status: 502, code: "server" },
  method_not_allowed: { status: 405, code: "bad_request" },
  invalid_target: { status: 502, code: "server" },
  unauthorized: { status: 401, code: "unauthorized" },
  invalid_url: { status: 400, code: "bad_request" },
};

function statusToCode(status: number): GrocyErrorCode {
  if (status === 401 || status === 403) return "unauthorized";
  if (status === 404) return "not_found";
  if (status === 400 || status === 422) return "bad_request";
  if (status >= 500) return "server";
  return "server";
}

function buildUrl(path: readonly (string | number)[], query: GrocyRequestOptions["query"]): string {
  const url = `/api/grocy/${path.map((segment) => encodeURIComponent(String(segment))).join("/")}`;
  if (!query) return url;
  const params = new URLSearchParams();
  const entries = Object.entries(query) as [string, string | number | boolean | readonly string[] | undefined][];
  for (const [key, value] of entries) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      const values = value as readonly string[];
      for (const entry of values) params.append(key, entry);
    } else {
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return search.length > 0 ? `${url}?${search}` : url;
}

interface ParsedErrorBody {
  serverMessage: string | null;
  bffCode: string | null;
}

/** BFF errors carry { error: { code, message } }; Grocy itself sends { error_message }. */
async function parseErrorBody(response: Response): Promise<ParsedErrorBody> {
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    return { serverMessage: null, bffCode: null };
  }
  if (typeof data !== "object" || data === null) return { serverMessage: null, bffCode: null };
  const record = data as Record<string, unknown>;
  if (typeof record.error_message === "string") {
    return { serverMessage: record.error_message, bffCode: null };
  }
  if (typeof record.error === "string") {
    return { serverMessage: record.error, bffCode: null };
  }
  if (typeof record.error === "object" && record.error !== null) {
    const inner = record.error as Record<string, unknown>;
    const message = typeof inner.message === "string" ? inner.message : null;
    const code = typeof inner.code === "string" ? inner.code : null;
    return { serverMessage: message, bffCode: code };
  }
  return { serverMessage: null, bffCode: null };
}

export async function grocyRequest<T>(
  path: readonly (string | number)[],
  schema: z.ZodType<T>,
  options: GrocyRequestOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const init: RequestInit = { method, headers: { accept: "application/json" } };
  if (method === "POST" || method === "PUT") {
    // Grocy's Slim routes parse the body for POST/PUT and reject requests
    // without a JSON content type ("Bad Content-Type"); empty object is fine.
    init.body = JSON.stringify(options.body ?? {});
    init.headers = { accept: "application/json", "content-type": "application/json" };
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), init);
  } catch {
    throw new GrocyApiError("network", "Network request failed", 0);
  }

  if (response.status === 204) {
    const parsed = schema.safeParse(undefined);
    if (!parsed.success) {
      throw new GrocyApiError("invalid_data", "Unexpected empty response", response.status);
    }
    return parsed.data;
  }

  if (!response.ok) {
    const { serverMessage, bffCode } = await parseErrorBody(response);
    const mapped = bffCode !== null ? BFF_ERROR_STATUS_MAP[bffCode] : undefined;
    const code: GrocyErrorCode = mapped?.code ?? statusToCode(response.status);
    throw new GrocyApiError(
      code,
      serverMessage ?? `Grocy API error (${response.status})`,
      response.status,
      serverMessage,
    );
  }

  // A 200 with a non-JSON body is a broken upstream, not a schema mismatch:
  // demo.grocy.info intermittently answers /stock/log with an empty text/html
  // page (gotchas №38) — that must surface as a server error with retry, not
  // as "unexpected data format" which reads like a client bug.
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("json")) {
    throw new GrocyApiError("server", "Grocy returned a non-JSON response", response.status);
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new GrocyApiError("invalid_data", "Response is not valid JSON", response.status);
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    console.warn(`[grocy-client] schema mismatch at /${path.join("/")}: ${parsed.error.message}`);
    throw new GrocyApiError("invalid_data", "Response failed schema validation", response.status);
  }
  return parsed.data;
}

/** For endpoints returning non-JSON bodies (iCal export). */
export async function grocyRawText(
  path: readonly (string | number)[],
  options: GrocyRequestOptions = {},
): Promise<string> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method: options.method ?? "GET",
      headers: { accept: "text/calendar, text/plain, */*" },
    });
  } catch {
    throw new GrocyApiError("network", "Network request failed", 0);
  }
  if (!response.ok) {
    const { serverMessage, bffCode } = await parseErrorBody(response);
    const mapped = bffCode !== null ? BFF_ERROR_STATUS_MAP[bffCode] : undefined;
    throw new GrocyApiError(
      mapped?.code ?? statusToCode(response.status),
      serverMessage ?? `Grocy API error (${response.status})`,
      response.status,
      serverMessage,
    );
  }
  return response.text();
}

/** For the files endpoint returning binary content. */
export async function grocyBlob(path: readonly (string | number)[]): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, undefined));
  } catch {
    throw new GrocyApiError("network", "Network request failed", 0);
  }
  if (!response.ok) {
    const { serverMessage, bffCode } = await parseErrorBody(response);
    const mapped = bffCode !== null ? BFF_ERROR_STATUS_MAP[bffCode] : undefined;
    throw new GrocyApiError(
      mapped?.code ?? statusToCode(response.status),
      serverMessage ?? `Grocy API error (${response.status})`,
      response.status,
      serverMessage,
    );
  }
  return response.blob();
}

/**
 * PUT with a raw binary body (file uploads). Grocy's FilesApiController writes
 * the request body to disk AS-IS — no JSON wrapper, no base64 decoding (spec:
 * application/octet-stream). The body must be the exact file bytes.
 */
export async function grocyRawUpload(
  path: readonly (string | number)[],
  body: Blob | ArrayBuffer,
  contentType = "application/octet-stream",
): Promise<undefined> {
  let response: Response;
  try {
    response = await fetch(buildUrl(path, undefined), {
      method: "PUT",
      headers: { accept: "application/json", "content-type": contentType },
      body,
    });
  } catch {
    throw new GrocyApiError("network", "Network request failed", 0);
  }
  if (response.status === 204) return;
  if (!response.ok) {
    const { serverMessage, bffCode } = await parseErrorBody(response);
    const mapped = bffCode !== null ? BFF_ERROR_STATUS_MAP[bffCode] : undefined;
    throw new GrocyApiError(
      mapped?.code ?? statusToCode(response.status),
      serverMessage ?? `Grocy API error (${response.status})`,
      response.status,
      serverMessage,
    );
  }
  return;
}
