import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

describe("BFF proxy route header forwarding", () => {
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_URL = "http://localhost:8080";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
    vi.restoreAllMocks();
  });

  it("forwards Idempotency-Key, If-Match, X-Business-ID, traceparent and auth cookie bearer token", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { id: "ord-1", status: "confirmed" }, meta: { requestId: "req-99" } }), {
        status: 200,
        headers: { "Content-Type": "application/json", "X-Request-Id": "req-99" },
      })
    );

    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/orders/ord-1/confirm",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          "x-business-id": "biz-1",
          "idempotency-key": "idem-confirm-123",
          "if-match": '"2"',
          traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
          cookie: "aibos_access_token=jwt-token-xyz",
        },
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "orders", "ord-1", "confirm"],
      }),
    });

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [, backendInit] = fetchSpy.mock.calls[0];
    const forwardedHeaders = backendInit?.headers as Headers;
    expect(forwardedHeaders.get("Authorization")).toBe("Bearer jwt-token-xyz");
    expect(forwardedHeaders.get("X-Business-ID")).toBe("biz-1");
    expect(forwardedHeaders.get("Idempotency-Key")).toBe("idem-confirm-123");
    expect(forwardedHeaders.get("If-Match")).toBe('"2"');
    expect(forwardedHeaders.get("traceparent")).toBe("00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01");
  });

  it("rejects cross-origin POST requests", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/orders",
      {
        method: "POST",
        headers: {
          origin: "https://evil.example.com",
        },
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "orders"],
      }),
    });

    expect(response.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("streams application/pdf binary responses without JSON corruption", async () => {
    const pdfPayload = new TextEncoder().encode("%PDF-1.4\n1 0 obj\n%%EOF\n");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(pdfPayload, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": 'attachment; filename="INV-1001.pdf"',
          "X-Request-Id": "req-pdf-1",
        },
      })
    );

    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/invoices/inv-1/pdf",
      {
        method: "GET",
        headers: {
          "x-business-id": "biz-1",
          cookie: "aibos_access_token=jwt-token-xyz",
        },
      }
    );

    const response = await GET(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "invoices", "inv-1", "pdf"],
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe('attachment; filename="INV-1001.pdf"');
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const received = new Uint8Array(await response.arrayBuffer());
    expect(new TextDecoder().decode(received)).toContain("%PDF-1.4");
  });

  it("streams text/event-stream responses and preserves Accept and Idempotency-Key headers", async () => {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(
          encoder.encode('event: message.started\ndata: {"messageId":"msg_1"}\n\n')
        );
        controller.enqueue(encoder.encode('event: text.delta\ndata: {"delta":"Hello"}\n\n'));
        controller.close();
      },
    });

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(sseStream, {
        status: 200,
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "X-Request-Id": "req-sse-1",
        },
      })
    );

    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/conversations/conv-1/messages",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          accept: "text/event-stream",
          "x-business-id": "biz-1",
          "idempotency-key": "idem-msg-1",
          cookie: "aibos_access_token=jwt-token-xyz",
        },
        body: JSON.stringify({ content: "Who has not paid me yet?", businessDataEnabled: true }),
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "conversations", "conv-1", "messages"],
      }),
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toContain("text/event-stream");
    expect(response.headers.get("Cache-Control")).toBe("private, no-cache, no-store");
    expect(response.headers.get("X-Accel-Buffering")).toBe("no");

    const [, init] = fetchSpy.mock.calls[0]!;
    const forwardedHeaders = new Headers(init?.headers);
    expect(forwardedHeaders.get("Accept")).toBe("text/event-stream");
    expect(forwardedHeaders.get("Idempotency-Key")).toBe("idem-msg-1");
    expect(forwardedHeaders.get("X-Business-ID")).toBe("biz-1");

    const text = await response.text();
    expect(text).toContain("event: message.started");
    expect(text).toContain('data: {"delta":"Hello"}');
  });

  it("refreshes session on pre-stream 401 and retries the SSE stream", async () => {
    const encoder = new TextEncoder();
    const sseStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('event: text.delta\ndata: {"delta":"OK"}\n\n'));
        controller.close();
      },
    });

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { code: "unauthorized", message: "expired" } }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: "fresh-access-jwt",
            refreshToken: "fresh-refresh-jwt",
            expiresIn: 900,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        )
      )
      .mockResolvedValueOnce(
        new Response(sseStream, {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        })
      );

    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/conversations/conv-1/messages",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "content-type": "application/json",
          accept: "text/event-stream",
          "x-business-id": "biz-1",
          cookie: "aibos_access_token=old-jwt; aibos_refresh_token=old-refresh",
        },
        body: JSON.stringify({ content: "Check stock" }),
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "conversations", "conv-1", "messages"],
      }),
    });

    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    expect(response.headers.get("set-cookie")).toContain("aibos_access_token=fresh-access-jwt");
    expect(await response.text()).toContain('data: {"delta":"OK"}');
  });

  it("preserves whitelisted plan limit error details and strips unknown internal keys", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "plan_limit_exceeded",
            message: "Monthly invoice issuance limit reached for free plan.",
            details: {
              planKey: "free",
              feature: "invoices_issued",
              limit: 25,
              consumed: 25,
              sqlState: "INTERNAL_SECRET_DEBUG",
            },
            requestId: "req-limit-1",
          },
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      )
    );

    const request = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/invoices/inv-1/issue",
      {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          "x-business-id": "biz-1",
          cookie: "aibos_access_token=jwt-token-xyz",
        },
      }
    );

    const response = await POST(request, {
      params: Promise.resolve({
        path: ["api", "v1", "businesses", "biz-1", "invoices", "inv-1", "issue"],
      }),
    });

    expect(response.status).toBe(403);
    const body = (await response.json()) as {
      error: { code: string; details?: Record<string, unknown> };
    };
    expect(body.error.code).toBe("plan_limit_exceeded");
    expect(body.error.details).toEqual({
      planKey: "free",
      feature: "invoices_issued",
      limit: 25,
      consumed: 25,
    });
  });

  it("forwards aibos_refresh_token cookie only on session-aware routes", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { sessions: [] }, meta: { requestId: "req-s1" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { customers: [] }, meta: { requestId: "req-c1" } }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    const sessionsReq = new NextRequest("http://localhost:3000/api/backend/api/v1/me/sessions", {
      method: "GET",
      headers: {
        cookie: "aibos_access_token=jwt-1; aibos_refresh_token=rt-secret; other=ignored",
      },
    });
    const sessionsRes = await GET(sessionsReq, {
      params: Promise.resolve({ path: ["api", "v1", "me", "sessions"] }),
    });
    expect(sessionsRes.status).toBe(200);
    const sessionsHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(sessionsHeaders.get("Cookie")).toBe("aibos_refresh_token=rt-secret");

    const regularReq = new NextRequest(
      "http://localhost:3000/api/backend/api/v1/businesses/biz-1/customers",
      {
        method: "GET",
        headers: {
          "x-business-id": "biz-1",
          cookie: "aibos_access_token=jwt-1; aibos_refresh_token=rt-secret",
        },
      }
    );
    const regularRes = await GET(regularReq, {
      params: Promise.resolve({ path: ["api", "v1", "businesses", "biz-1", "customers"] }),
    });
    expect(regularRes.status).toBe(200);
    const regularHeaders = fetchSpy.mock.calls[1][1]?.headers as Headers;
    expect(regularHeaders.get("Cookie")).toBeNull();
  });

  it("forwards aibos_refresh_token cookie on POST /api/v1/auth/logout and clears session cookies", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ data: { message: "Logged out successfully" }, meta: { requestId: "req-out" } }), {
        status: 200,
        headers: { "Content-Type": "application/json", "X-Request-Id": "req-out" },
      })
    );

    const logoutReq = new NextRequest("http://localhost:3000/api/backend/api/v1/auth/logout", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        cookie: "aibos_access_token=jwt-1; aibos_refresh_token=rt-secret",
      },
    });
    const logoutRes = await POST(logoutReq, {
      params: Promise.resolve({ path: ["api", "v1", "auth", "logout"] }),
    });

    expect(logoutRes.status).toBe(200);
    const forwardedHeaders = fetchSpy.mock.calls[0][1]?.headers as Headers;
    expect(forwardedHeaders.get("Authorization")).toBe("Bearer jwt-1");
    expect(forwardedHeaders.get("Cookie")).toBe("aibos_refresh_token=rt-secret");
    expect(logoutRes.headers.get("set-cookie")).toContain("aibos_refresh_token=;");
  });

  it("clears session cookies on unverified registration and email_not_verified errors", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              verificationRequired: true,
              message: "Registration successful. Please verify your email before signing in.",
              user: { id: "usr-new", email: "new@example.com", status: "unverified", verifiedAt: null },
            },
            meta: { requestId: "req-reg" },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: { code: "email_not_verified", message: "Verify your email before signing in" },
            meta: { requestId: "req-unverified" },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        )
      );

    const regReq = new NextRequest("http://localhost:3000/api/backend/api/v1/auth/register", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
        cookie: "aibos_access_token=stale-jwt; aibos_refresh_token=stale-rt",
      },
      body: JSON.stringify({ email: "new@example.com", password: "Password123!", fullName: "New User" }),
    });
    const regRes = await POST(regReq, {
      params: Promise.resolve({ path: ["api", "v1", "auth", "register"] }),
    });
    expect(regRes.status).toBe(201);
    expect(regRes.headers.get("set-cookie")).toContain("aibos_access_token=;");
    expect(regRes.headers.get("set-cookie")).toContain("aibos_refresh_token=;");

    const loginReq = new NextRequest("http://localhost:3000/api/backend/api/v1/auth/login", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        "content-type": "application/json",
        cookie: "aibos_access_token=stale-jwt; aibos_refresh_token=stale-rt",
      },
      body: JSON.stringify({ email: "new@example.com", password: "Password123!" }),
    });
    const loginRes = await POST(loginReq, {
      params: Promise.resolve({ path: ["api", "v1", "auth", "login"] }),
    });
    expect(loginRes.status).toBe(403);
    expect(loginRes.headers.get("set-cookie")).toContain("aibos_access_token=;");
    expect(loginRes.headers.get("set-cookie")).toContain("aibos_refresh_token=;");
  });
});
