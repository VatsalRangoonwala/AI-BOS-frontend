import { NextResponse, NextRequest } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ACCESS_TOKEN_COOKIE = "aibos_access_token";
const REFRESH_TOKEN_COOKIE = "aibos_refresh_token";
const REQUEST_TIMEOUT_MS = 15_000;
const STREAM_TIMEOUT_MS = 65_000;
const MAX_REQUEST_BODY_BYTES = 1_048_576;
const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const AUTH_EXCHANGE_PATHS = new Set([
  "api/v1/auth/login",
  "api/v1/auth/register",
  "api/v1/auth/refresh",
]);
const SESSION_COOKIE_FORWARD_PATHS = new Set([
  "api/v1/auth/logout",
  "api/v1/auth/change-password",
  "api/v1/me/sessions",
  "api/v1/me/sessions/revoke-others",
]);

type RouteContext = { params: Promise<{ path: string[] }> };
type TokenPair = { accessToken: string; refreshToken?: string; expiresIn?: number };

type BackendResponse = {
  body: unknown;
  rawBody?: ArrayBuffer;
  rawStream?: ReadableStream<Uint8Array> | null;
  contentType?: string;
  headers: Headers;
  status: number;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function unwrapData(value: unknown): unknown {
  return isRecord(value) && "data" in value ? value.data : value;
}

function parseJson(text: string): unknown {
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function getBackendUrl(path: string, search: string): URL | null {
  const configuredUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!configuredUrl) return null;

  try {
    const baseUrl = new URL(configuredUrl);
    if (process.env.NODE_ENV === "production" && baseUrl.protocol !== "https:") {
      return null;
    }

    const target = new URL(path, baseUrl.href.endsWith("/") ? baseUrl.href : `${baseUrl.href}/`);
    target.search = search;
    return target;
  } catch {
    return null;
  }
}

function isSafePath(path: string[]): boolean {
  return (
    path.length >= 3 &&
    path[0] === "api" &&
    path[1] === "v1" &&
    path.every(
      (segment) =>
        segment !== "." && segment !== ".." && /^[a-zA-Z0-9._-]{1,128}$/.test(segment)
    )
  );
}

function getRequestId(request: NextRequest): string {
  const incoming = request.headers.get("x-request-id");
  return incoming && /^[a-zA-Z0-9_-]{1,128}$/.test(incoming)
    ? incoming
    : crypto.randomUUID();
}

function jsonResponse(body: unknown, status: number, requestId: string): NextResponse {
  const response = NextResponse.json(body, { status });
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Vary", "Cookie");
  response.headers.set("X-Request-ID", requestId);
  return response;
}

const SAFE_ERROR_DETAIL_KEYS = new Set([
  "planKey",
  "requiredPlan",
  "feature",
  "metric",
  "limit",
  "consumed",
  "currentCount",
  "remaining",
  "periodKey",
  "status",
]);

function publicError(status: number, requestId: string, value?: unknown): NextResponse {
  const error = isRecord(value) && isRecord(value.error) ? value.error : value;
  const rawCode = isRecord(error) && typeof error.code === "string" ? error.code : "request_failed";
  const fieldErrors =
    isRecord(error) && isRecord(error.fieldErrors)
      ? Object.fromEntries(
          Object.entries(error.fieldErrors).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === "string" && entry[0].length <= 128 && entry[1].length <= 500
          )
        )
      : undefined;

  const detailEntries =
    isRecord(error) && isRecord(error.details)
      ? Object.entries(error.details).filter((entry): entry is [string, string | number | boolean | null] => {
          const [key, val] = entry;
          if (!SAFE_ERROR_DETAIL_KEYS.has(key)) return false;
          if (val === null || typeof val === "boolean") return true;
          if (typeof val === "number") return Number.isFinite(val);
          if (typeof val === "string") return val.length <= 256;
          return false;
        })
      : [];
  const details = detailEntries.length > 0 ? Object.fromEntries(detailEntries) : undefined;

  const defaultMessage =
    status === 401
      ? "Your session has ended. Please sign in again."
      : status === 403
        ? "You do not have permission to perform that action."
        : status === 404
          ? "The requested record could not be found."
          : status === 409
            ? "A record with this identifier already exists."
            : status >= 500
              ? "The service is temporarily unavailable. Please try again."
              : "We could not complete that request. Please review the details and try again.";

  const message =
    isRecord(error) && typeof error.message === "string" && error.message.length > 0
      ? error.message
      : defaultMessage;

  return jsonResponse(
    {
      error: {
        code: rawCode.slice(0, 128),
        message,
        fieldErrors,
        ...(details ? { details } : {}),
        requestId,
      },
    },
    status,
    requestId
  );
}

function extractTokens(value: unknown): TokenPair | null {
  const data = unwrapData(value);
  if (!isRecord(data) || typeof data.accessToken !== "string" || !data.accessToken) {
    return null;
  }

  return {
    accessToken: data.accessToken,
    refreshToken: typeof data.refreshToken === "string" ? data.refreshToken : undefined,
    expiresIn:
      typeof data.expiresIn === "number" && Number.isFinite(data.expiresIn)
        ? Math.min(Math.max(Math.floor(data.expiresIn), 60), 86_400)
        : undefined,
  };
}

function stripTokens(value: unknown): unknown {
  const strip = (data: unknown) => {
    if (!isRecord(data)) return data;
    const copy = { ...data };
    delete (copy as { accessToken?: unknown }).accessToken;
    delete (copy as { refreshToken?: unknown }).refreshToken;
    return copy;
  };

  if (isRecord(value) && "data" in value) {
    return { ...value, data: strip(value.data) };
  }

  return strip(value);
}

function setSessionCookies(response: NextResponse, tokens: TokenPair) {
  const secure = process.env.NODE_ENV === "production";
  const sharedOptions = {
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    secure,
  };

  response.cookies.set(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
    ...sharedOptions,
    maxAge: tokens.expiresIn ?? 900,
    priority: "high",
  });

  if (tokens.refreshToken) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
      ...sharedOptions,
      maxAge: 60 * 60 * 24 * 7,
      priority: "high",
    });
  } else {
    response.cookies.set(REFRESH_TOKEN_COOKIE, "", { ...sharedOptions, maxAge: 0 });
  }
}

function clearSessionCookies(response: NextResponse) {
  const options = {
    httpOnly: true,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
  response.cookies.set(ACCESS_TOKEN_COOKIE, "", { ...options, maxAge: 0 });
  response.cookies.set(REFRESH_TOKEN_COOKIE, "", { ...options, maxAge: 0 });
}

function isEmailNotVerifiedError(body: unknown): boolean {
  if (!body || typeof body !== "object") return false;
  const err = (body as { error?: { code?: unknown } }).error;
  return err?.code === "email_not_verified";
}

function isUnverifiedMeResponse(routePath: string, status: number, body: unknown): boolean {
  if (routePath !== "api/v1/me" || status < 200 || status >= 300 || !body || typeof body !== "object") {
    return false;
  }
  const user = (body as { data?: { user?: { status?: unknown; verifiedAt?: unknown; emailVerifiedAt?: unknown } } })
    .data?.user;
  if (!user || typeof user !== "object") return false;
  if (typeof user.status === "string" && user.status.toLowerCase() === "unverified") {
    return true;
  }
  const hasTimestampField = user.verifiedAt !== undefined || user.emailVerifiedAt !== undefined;
  return hasTimestampField && !user.verifiedAt && !user.emailVerifiedAt;
}

function hasSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return origin === request.nextUrl.origin;
}

function headersForBackend(
  request: NextRequest,
  requestId: string,
  accessToken?: string,
  refreshTokenCookie?: string
): Headers {
  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  const accept = request.headers.get("accept");
  const businessId = request.headers.get("x-business-id");
  const idempotencyKey = request.headers.get("idempotency-key");
  const ifMatch = request.headers.get("if-match");
  const traceparent = request.headers.get("traceparent");

  const normalizedAccept = accept?.trim() ?? "";
  if (normalizedAccept.includes("text/event-stream")) {
    headers.set("Accept", normalizedAccept);
  } else {
    headers.set(
      "Accept",
      normalizedAccept.includes("application/json") ? normalizedAccept : "application/json"
    );
  }
  headers.set("X-Request-ID", requestId);
  if (traceparent && /^[0-9a-f]{2}-[0-9a-f]{32}-[0-9a-f]{16}-[0-9a-f]{2}$/i.test(traceparent.trim())) {
    headers.set("traceparent", traceparent.trim().toLowerCase());
  }

  if (contentType) headers.set("Content-Type", contentType);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  if (refreshTokenCookie) {
    headers.set("Cookie", `${REFRESH_TOKEN_COOKIE}=${refreshTokenCookie}`);
  }
  if (businessId && /^[a-zA-Z0-9_-]{1,128}$/.test(businessId)) {
    headers.set("X-Business-ID", businessId);
  }
  if (idempotencyKey && /^[\x21-\x7E]{1,128}$/.test(idempotencyKey.trim())) {
    headers.set("Idempotency-Key", idempotencyKey.trim());
  }
  if (ifMatch && /^(?:W\/)?"?[A-Za-z0-9._*-]{1,64}"?$/.test(ifMatch.trim())) {
    headers.set("If-Match", ifMatch.trim());
  }

  return headers;
}

async function readBody(request: NextRequest): Promise<ArrayBuffer | undefined> {
  if (!UNSAFE_METHODS.has(request.method) || !request.body) return undefined;

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
    throw new Error("payload_too_large");
  }

  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_REQUEST_BODY_BYTES) throw new Error("payload_too_large");
  return body;
}

function wrapStreamWithCleanup(
  upstream: ReadableStream<Uint8Array> | null,
  onDone: (aborted: boolean) => void
): ReadableStream<Uint8Array> {
  if (!upstream) {
    onDone(false);
    return new ReadableStream<Uint8Array>({
      start(controller) {
        controller.close();
      },
    });
  }
  const reader = upstream.getReader();
  let finished = false;
  const finish = (aborted: boolean) => {
    if (finished) return;
    finished = true;
    onDone(aborted);
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          finish(false);
          controller.close();
          return;
        }
        controller.enqueue(value);
      } catch (error) {
        finish(true);
        controller.error(error);
      }
    },
    async cancel(reason) {
      finish(true);
      await reader.cancel(reason).catch(() => undefined);
    },
  });
}

async function fetchBackend(
  url: URL,
  request: NextRequest,
  requestId: string,
  body: BodyInit | undefined,
  accessToken?: string,
  refreshTokenCookie?: string
): Promise<BackendResponse> {
  const isStreamRequest = (request.headers.get("accept") ?? "").includes("text/event-stream");
  const controller = new AbortController();
  const timeout = setTimeout(
    () => controller.abort(),
    isStreamRequest ? STREAM_TIMEOUT_MS : REQUEST_TIMEOUT_MS
  );
  const onAbort = () => controller.abort();
  request.signal?.addEventListener("abort", onAbort, { once: true });
  if (request.signal?.aborted) {
    controller.abort();
  }

  let handoffStream = false;
  const cleanup = (abortUpstream = false) => {
    clearTimeout(timeout);
    request.signal?.removeEventListener("abort", onAbort);
    if (abortUpstream) {
      controller.abort();
    }
  };

  try {
    const response = await fetch(url, {
      method: request.method,
      headers: headersForBackend(request, requestId, accessToken, refreshTokenCookie),
      body,
      cache: "no-store",
      redirect: "error",
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") ?? "";
    if (response.ok && contentType.toLowerCase().startsWith("text/event-stream")) {
      handoffStream = true;
      return {
        body: null,
        rawStream: wrapStreamWithCleanup(response.body, (aborted) => cleanup(aborted)),
        contentType,
        headers: response.headers,
        status: response.status,
      };
    }

    if (contentType.toLowerCase().startsWith("application/pdf")) {
      return {
        body: null,
        rawBody: await response.arrayBuffer(),
        contentType,
        headers: response.headers,
        status: response.status,
      };
    }

    return {
      body: parseJson(await response.text()),
      contentType,
      headers: response.headers,
      status: response.status,
    };
  } finally {
    if (!handoffStream) {
      cleanup();
    }
  }
}

async function refreshSession(requestId: string, refreshToken: string) {
  const refreshUrl = getBackendUrl("api/v1/auth/refresh", "");
  if (!refreshUrl) return null;

  const refreshRequest = new NextRequest(refreshUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
  });
  const response = await fetchBackend(
    refreshUrl,
    refreshRequest,
    requestId,
    new TextEncoder().encode(JSON.stringify({ refreshToken }))
  );

  return response.status >= 200 && response.status < 300 ? extractTokens(response.body) : null;
}

async function handle(request: NextRequest, context: RouteContext): Promise<NextResponse> {
  const { path } = await context.params;
  const requestId = getRequestId(request);
  const routePath = path.join("/");

  if (!isSafePath(path)) {
    return publicError(404, requestId);
  }

  if (UNSAFE_METHODS.has(request.method) && !hasSameOrigin(request)) {
    return publicError(403, requestId, { error: { code: "invalid_origin" } });
  }

  let body: ArrayBuffer | undefined;
  try {
    body = await readBody(request);
  } catch {
    return publicError(413, requestId, { error: { code: "payload_too_large" } });
  }

  const targetUrl = getBackendUrl(routePath, request.nextUrl.search);
  if (!targetUrl) {
    return publicError(503, requestId, {
      code: "backend_not_configured",
      message: "Backend API URL is not configured. Please set NEXT_PUBLIC_API_URL in your server environment.",
    });
  }

  const accessToken = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  const forwardSessionCookie =
    SESSION_COOKIE_FORWARD_PATHS.has(routePath) && refreshToken ? refreshToken : undefined;
  let backendResponse: BackendResponse;
  let refreshedTokens: TokenPair | null = null;

  try {
    backendResponse = await fetchBackend(
      targetUrl,
      request,
      requestId,
      body,
      accessToken,
      forwardSessionCookie
    );

    if (backendResponse.status === 401 && !AUTH_EXCHANGE_PATHS.has(routePath) && refreshToken) {
      refreshedTokens = await refreshSession(requestId, refreshToken);
      if (refreshedTokens) {
        const retriedSessionCookie =
          SESSION_COOKIE_FORWARD_PATHS.has(routePath)
            ? refreshedTokens.refreshToken ?? refreshToken
            : undefined;
        backendResponse = await fetchBackend(
          targetUrl,
          request,
          requestId,
          body,
          refreshedTokens.accessToken,
          retriedSessionCookie
        );
      }
    }
  } catch {
    return publicError(502, requestId, {
      code: "backend_unreachable",
      message: "Unable to connect to the backend service. Please check your network or server status.",
    });
  }

  if (backendResponse.status < 200 || backendResponse.status >= 300) {
    const errorBody =
      backendResponse.rawBody && backendResponse.body === null
        ? parseJson(new TextDecoder().decode(backendResponse.rawBody))
        : backendResponse.body;
    const response = publicError(backendResponse.status, requestId, errorBody);
    if (
      backendResponse.status === 401 ||
      routePath === "api/v1/auth/logout" ||
      isEmailNotVerifiedError(errorBody)
    ) {
      clearSessionCookies(response);
    }
    return response;
  }

  if (backendResponse.rawStream !== undefined) {
    const resHeaders = new Headers();
    resHeaders.set("Content-Type", backendResponse.contentType || "text/event-stream; charset=utf-8");
    resHeaders.set("Cache-Control", "private, no-cache, no-store");
    resHeaders.set("Connection", "keep-alive");
    resHeaders.set("X-Accel-Buffering", "no");
    resHeaders.set("X-Content-Type-Options", "nosniff");
    resHeaders.set("X-Request-ID", backendResponse.headers.get("x-request-id") ?? requestId);
    const response = new NextResponse(backendResponse.rawStream, {
      status: backendResponse.status,
      headers: resHeaders,
    });
    if (refreshedTokens) setSessionCookies(response, refreshedTokens);
    return response;
  }

  if (backendResponse.rawBody !== undefined) {
    const resHeaders = new Headers();
    resHeaders.set("Content-Type", backendResponse.contentType || "application/pdf");
    const disposition = backendResponse.headers.get("content-disposition");
    if (disposition) {
      resHeaders.set("Content-Disposition", disposition);
    }
    resHeaders.set("X-Content-Type-Options", "nosniff");
    resHeaders.set("Cache-Control", "private, no-store");
    resHeaders.set("X-Request-ID", backendResponse.headers.get("x-request-id") ?? requestId);
    const response = new NextResponse(backendResponse.rawBody, {
      status: backendResponse.status,
      headers: resHeaders,
    });
    if (refreshedTokens) setSessionCookies(response, refreshedTokens);
    return response;
  }

  const loginTokens = AUTH_EXCHANGE_PATHS.has(routePath) ? extractTokens(backendResponse.body) : null;
  const response = jsonResponse(
    loginTokens ? stripTokens(backendResponse.body) : backendResponse.body,
    backendResponse.status,
    backendResponse.headers.get("x-request-id") ?? requestId
  );

  if (loginTokens) setSessionCookies(response, loginTokens);
  if (refreshedTokens) setSessionCookies(response, refreshedTokens);
  if (
    routePath === "api/v1/auth/logout" ||
    (routePath === "api/v1/auth/register" && !loginTokens) ||
    isUnverifiedMeResponse(routePath, backendResponse.status, backendResponse.body)
  ) {
    clearSessionCookies(response);
  }
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
