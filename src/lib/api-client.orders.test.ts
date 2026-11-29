import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiClient,
  setStoredActiveBusinessId,
  toFrontendOrder,
  toFrontendProduct,
  type BackendOrder,
  type BackendProduct,
} from "./api-client";

describe("Orders API client & mappers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps BackendProduct onHand and reserved into availableStock", () => {
    const product: BackendProduct = {
      id: "11111111-1111-1111-1111-111111111111",
      businessId: "22222222-2222-2222-2222-222222222222",
      name: "Boat Earphones",
      sku: "BOAT-1",
      category: "Audio",
      description: "Wireless earphones",
      unit: "piece",
      salePriceMinor: 150000,
      costPriceMinor: 90000,
      currency: "INR",
      taxRateBasisPoints: 1800,
      reorderLevel: 5,
      onHand: 10,
      reserved: 6,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    };

    const mapped = toFrontendProduct(product);
    expect(mapped.currentStock).toBe(10);
    expect(mapped.onHand).toBe(10);
    expect(mapped.reserved).toBe(6);
    expect(mapped.availableStock).toBe(4);
    expect(mapped.stockStatus).toBe("low_stock");
  });

  it("maps BackendOrder minor units to rupees and keeps version metadata", () => {
    const backendOrder: BackendOrder = {
      id: "33333333-3333-3333-3333-333333333333",
      businessId: "22222222-2222-2222-2222-222222222222",
      customerId: "44444444-4444-4444-4444-444444444444",
      customerName: "Rahul Verma",
      orderNumber: "ORD-1001",
      invoiceId: null,
      status: "confirmed",
      paymentStatus: "unpaid",
      subtotalMinor: 300000,
      discountMinor: 15000,
      totalMinor: 285000,
      currency: "INR",
      notes: "Urgent pickup",
      source: "web",
      orderDate: "2026-08-01T00:00:00Z",
      confirmedAt: "2026-08-01T01:00:00Z",
      completedAt: null,
      cancelledAt: null,
      version: 2,
      items: [
        {
          id: "55555555-5555-5555-5555-555555555555",
          productId: "11111111-1111-1111-1111-111111111111",
          productName: "Boat Earphones",
          sku: "BOAT-1",
          unit: "piece",
          quantity: 2,
          unitPriceMinor: 150000,
          discountMinor: 0,
          lineTotalMinor: 300000,
        },
      ],
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T01:00:00Z",
    };

    const mapped = toFrontendOrder(backendOrder);
    expect(mapped.subtotal).toBe(3000);
    expect(mapped.discount).toBe(150);
    expect(mapped.total).toBe(2850);
    expect(mapped.customerName).toBe("Rahul Verma");
    expect(mapped.version).toBe(2);
    expect(mapped.items[0].unitPrice).toBe(1500);
    expect(mapped.items[0].lineTotal).toBe(3000);
  });

  it("sends Idempotency-Key and If-Match headers on order confirmation and surfaces conflict errors", async () => {
    setStoredActiveBusinessId("biz-123");
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "insufficient_stock",
            message: "insufficient available stock to confirm order",
            requestId: "req-1",
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      )
    );

    await expect(
      apiClient.orders.confirm("biz-123", "ord-456", {
        idempotencyKey: "idem-key-1",
        version: 3,
      })
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      code: "insufficient_stock",
    } satisfies Partial<ApiError>);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe("/api/backend/api/v1/businesses/biz-123/orders/ord-456/confirm");
    const headers = init?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("idem-key-1");
    expect(headers.get("If-Match")).toBe("3");
    expect(headers.get("X-Business-ID")).toBe("biz-123");
  });
});
