import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiClient,
  setStoredActiveBusinessId,
  toFrontendBusiness,
  toFrontendInvoice,
  type BackendInvoice,
  type BusinessData,
} from "./api-client";

describe("Invoices API client & mappers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const sampleBackendInvoice: BackendInvoice = {
    id: "77777777-7777-7777-7777-777777777777",
    businessId: "22222222-2222-2222-2222-222222222222",
    customerId: "44444444-4444-4444-4444-444444444444",
    customerName: "Asha Kirana",
    orderId: "33333333-3333-3333-3333-333333333333",
    invoiceNumber: "INV-1001",
    billingAddress: "42 Bazaar Street, Pune",
    status: "sent",
    deliveryStatus: "sent",
    invoiceDate: "2026-11-29T00:00:00Z",
    dueDate: "2026-12-06T00:00:00Z",
    issuedAt: "2026-11-29T01:00:00Z",
    voidedAt: null,
    reference: "ORD-1001",
    notes: "Payment within 7 days",
    subtotalMinor: 300000,
    discountMinor: 10000,
    taxRateBasisPoints: 1800,
    taxAmountMinor: 52200,
    totalMinor: 342200,
    amountPaidMinor: 0,
    balanceDueMinor: 342200,
    currency: "INR",
    pdfFileId: "88888888-8888-8888-8888-888888888888",
    version: 2,
    items: [
      {
        id: "66666666-6666-6666-6666-666666666666",
        productId: "11111111-1111-1111-1111-111111111111",
        productName: "Induction Stove",
        sku: "STOVE-1",
        unit: "piece",
        quantity: 2,
        unitPriceMinor: 150000,
        discountMinor: 0,
        taxRateBasisPoints: 1800,
        taxAmountMinor: 54000,
        lineTotalMinor: 300000,
      },
    ],
    createdAt: "2026-11-29T00:00:00Z",
    updatedAt: "2026-11-29T01:00:00Z",
  };

  it("maps BackendInvoice minor units and tax basis points into frontend rupees and percent", () => {
    const mapped = toFrontendInvoice(sampleBackendInvoice);
    expect(mapped.subtotal).toBe(3000);
    expect(mapped.discount).toBe(100);
    expect(mapped.taxRate).toBe(18);
    expect(mapped.taxAmount).toBe(522);
    expect(mapped.total).toBe(3422);
    expect(mapped.balanceDue).toBe(3422);
    expect(mapped.customerName).toBe("Asha Kirana");
    expect(mapped.billingAddress?.line1).toBe("42 Bazaar Street, Pune");
    expect(mapped.version).toBe(2);
    expect(mapped.items[0].taxRate).toBe(18);
    expect(mapped.items[0].taxAmount).toBe(540);
  });

  it("maps BusinessData into Business shape for InvoicePreview", () => {
    const bizData: BusinessData = {
      id: "22222222-2222-2222-2222-222222222222",
      name: "Kiran Store",
      legalName: "Kiran Enterprises LLP",
      phone: "+919876543210",
      address: "10 MG Road, Bengaluru",
      timezone: "Asia/Kolkata",
      currency: "INR",
      invoicePrefix: "INV-",
      invoiceSequence: 1001,
      status: "active",
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    };

    const biz = toFrontendBusiness(bizData);
    expect(biz.name).toBe("Kiran Enterprises LLP");
    expect(biz.mobile).toBe("+919876543210");
    expect(biz.address.line1).toBe("10 MG Road, Bengaluru");
  });

  it("sends Idempotency-Key and If-Match headers on invoice mutations and parses PDF download", async () => {
    setStoredActiveBusinessId(sampleBackendInvoice.businessId);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: sampleBackendInvoice }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'attachment; filename="INV-1001.pdf"',
          },
        })
      );

    await apiClient.invoices.issue(sampleBackendInvoice.businessId, sampleBackendInvoice.id, {
      version: 1,
      idempotencyKey: "issue-key-1",
    });

    const [, issueInit] = fetchSpy.mock.calls[0];
    const headers = new Headers(issueInit?.headers);
    expect(headers.get("If-Match")).toBe("1");
    expect(headers.get("Idempotency-Key")).toBe("issue-key-1");

    const pdf = await apiClient.invoices.downloadPdf(
      sampleBackendInvoice.businessId,
      sampleBackendInvoice.id
    );
    expect(pdf.filename).toBe("INV-1001.pdf");
    expect(pdf.blob.size).toBe(4);
  });

  it("normalizes backend PDF errors into ApiError", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "not_found", message: "Invoice not found" } }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      })
    );

    await expect(
      apiClient.invoices.downloadPdf(sampleBackendInvoice.businessId, sampleBackendInvoice.id)
    ).rejects.toBeInstanceOf(ApiError);
  });
});
