import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

describe("BFF proxy route header forwarding", () => {
  const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

  beforeEach(() => {
    process.env.NEXT_PUBLIC_API_URL = "http://localhost:8080";
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
    vi.restoreAllMocks();
  });

  it("forwards Idempotency-Key, If-Match, X-Business-ID and auth cookie bearer token", async () => {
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
});
