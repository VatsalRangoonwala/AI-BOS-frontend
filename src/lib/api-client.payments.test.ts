import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ApiError,
  apiClient,
  setStoredActiveBusinessId,
  toFrontendCustomer,
  toFrontendCustomerLedgerEntry,
  toFrontendPayment,
  toFrontendPaymentReminder,
  type BackendCustomer,
  type BackendPayment,
  type BackendPaymentReminder,
  type CustomerLedgerSummary,
} from "./api-client";

describe("Payments, reminders & ledger API client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const bizId = "22222222-2222-2222-2222-222222222222";
  const customerId = "44444444-4444-4444-4444-444444444444";
  const invoiceId = "77777777-7777-7777-7777-777777777777";
  const paymentId = "99999999-9999-9999-9999-999999999999";

  const sampleBackendPayment: BackendPayment = {
    id: paymentId,
    businessId: bizId,
    customerId,
    customerName: "Asha Kirana",
    paymentNumber: "PAY-1001",
    amountMinor: 250000,
    allocatedMinor: 150000,
    unallocatedMinor: 100000,
    currency: "INR",
    method: "upi",
    status: "completed",
    receivedAt: "2026-12-01T10:30:00Z",
    reference: "UTR98765",
    notes: "Partial advance + invoice settlement",
    recordedBy: "11111111-1111-1111-1111-111111111111",
    recordedByName: "Rohan",
    version: 3,
    allocations: [
      {
        id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        paymentId,
        invoiceId,
        invoiceNumber: "INV-1001",
        amountMinor: 150000,
        createdAt: "2026-12-01T10:30:00Z",
      },
    ],
    createdAt: "2026-12-01T10:30:00Z",
    updatedAt: "2026-12-01T10:30:00Z",
  };

  it("maps BackendPayment minor units and multi-allocation details into rupees", () => {
    const mapped = toFrontendPayment(sampleBackendPayment);
    expect(mapped.amount).toBe(2500);
    expect(mapped.allocatedAmount).toBe(1500);
    expect(mapped.unallocatedAmount).toBe(1000);
    expect(mapped.paymentNumber).toBe("PAY-1001");
    expect(mapped.invoiceId).toBe(invoiceId);
    expect(mapped.invoiceNumber).toBe("INV-1001");
    expect(mapped.version).toBe(3);
    expect(mapped.allocations?.[0]?.amount).toBe(1500);

    const multiMapped = toFrontendPayment({
      ...sampleBackendPayment,
      allocations: [
        sampleBackendPayment.allocations[0]!,
        {
          id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
          paymentId,
          invoiceId: "88888888-8888-8888-8888-888888888888",
          invoiceNumber: "INV-1002",
          amountMinor: 100000,
          createdAt: "2026-12-01T10:30:00Z",
        },
      ],
    });
    expect(multiMapped.invoiceNumber).toBe("2 invoices");
  });

  it("maps BackendPaymentReminder, BackendCustomer balances, and CustomerLedgerSummary", () => {
    const reminder: BackendPaymentReminder = {
      id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
      businessId: bizId,
      customerId,
      customerName: "Asha Kirana",
      customerMobile: "+919876543210",
      customerEmail: "asha@example.com",
      invoiceId,
      invoiceNumber: "INV-1001",
      outstandingMinor: 120000,
      dueDate: "2026-12-05T00:00:00Z",
      channel: "whatsapp",
      status: "scheduled",
      lastSentAt: null,
      scheduledFor: "2026-12-04T04:30:00Z",
      message: "Friendly reminder",
      createdAt: "2026-12-01T10:00:00Z",
      updatedAt: "2026-12-01T10:00:00Z",
    };

    const mappedReminder = toFrontendPaymentReminder(reminder);
    expect(mappedReminder.outstandingAmount).toBe(1200);
    expect(mappedReminder.invoiceNumber).toBe("INV-1001");
    expect(mappedReminder.channel).toBe("whatsapp");
    expect(mappedReminder.status).toBe("scheduled");

    const backendCustomer: BackendCustomer = {
      id: customerId,
      businessId: bizId,
      name: "Asha Kirana",
      phone: "+919876543210",
      email: "asha@example.com",
      address: "Pune",
      archivedAt: null,
      totalBilledMinor: 500000,
      totalPaidMinor: 250000,
      outstandingMinor: 250000,
      lastTransactionAt: "2026-12-01T10:30:00Z",
      createdAt: "2026-11-01T00:00:00Z",
      updatedAt: "2026-12-01T10:30:00Z",
    };

    const ledgerSummary: CustomerLedgerSummary = {
      customerId,
      totalBilledMinor: 500000,
      totalPaidMinor: 250000,
      allocatedMinor: 150000,
      unallocatedCreditMinor: 100000,
      outstandingMinor: 350000,
      overdueMinor: 100000,
      currency: "INR",
      lastTransactionAt: "2026-12-01T10:30:00Z",
      entries: [
        {
          id: "entry-1",
          businessId: bizId,
          customerId,
          transactionType: "payment",
          date: "2026-12-01T10:30:00Z",
          description: "Payment received via upi",
          referenceId: paymentId,
          referenceNumber: "PAY-1001",
          debitMinor: 0,
          creditMinor: 250000,
          runningBalanceMinor: 250000,
        },
      ],
    };

    const mappedCustomer = toFrontendCustomer(backendCustomer, ledgerSummary);
    expect(mappedCustomer.totalPurchases).toBe(5000);
    expect(mappedCustomer.totalPaid).toBe(2500);
    expect(mappedCustomer.outstandingBalance).toBe(3500);

    const mappedEntry = toFrontendCustomerLedgerEntry(ledgerSummary.entries[0]!);
    expect(mappedEntry.credit).toBe(2500);
    expect(mappedEntry.debit).toBe(0);
    expect(mappedEntry.runningBalance).toBe(2500);
    expect(mappedEntry.referenceNumber).toBe("PAY-1001");
  });

  it("sends Idempotency-Key, If-Match, and query filters for payments and reminders endpoints", async () => {
    setStoredActiveBusinessId(bizId);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: sampleBackendPayment }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: sampleBackendPayment }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            data: {
              id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
              businessId: bizId,
              customerId,
              invoiceId,
              outstandingMinor: 100000,
              dueDate: "2026-12-05T00:00:00Z",
              channel: "whatsapp",
              status: "cancelled",
              message: "Reminder",
              createdAt: "2026-12-01T10:00:00Z",
              updatedAt: "2026-12-01T10:05:00Z",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    await apiClient.payments.create(
      bizId,
      {
        customerId,
        invoiceId,
        amountMinor: 150000,
        method: "upi",
        reference: "UTR123",
      },
      { idempotencyKey: "pay-create-1" }
    );

    const [, createInit] = fetchSpy.mock.calls[0]!;
    expect(new Headers(createInit?.headers).get("Idempotency-Key")).toBe("pay-create-1");

    await apiClient.payments.allocate(
      bizId,
      paymentId,
      { allocations: [{ invoiceId, amountMinor: 100000 }] },
      { idempotencyKey: "pay-alloc-1", version: 3 }
    );

    const [allocUrl, allocInit] = fetchSpy.mock.calls[1]!;
    expect(String(allocUrl)).toContain(`/payments/${paymentId}/allocations`);
    const allocHeaders = new Headers(allocInit?.headers);
    expect(allocHeaders.get("Idempotency-Key")).toBe("pay-alloc-1");
    expect(allocHeaders.get("If-Match")).toBe("3");

    const cancelled = await apiClient.paymentReminders.cancel(
      bizId,
      "cccccccc-cccc-cccc-cccc-cccccccccccc",
      { idempotencyKey: "rem-cancel-1" }
    );
    expect(cancelled.status).toBe("cancelled");
    const [cancelUrl, cancelInit] = fetchSpy.mock.calls[2]!;
    expect(String(cancelUrl)).toContain("/payment-reminders/cccccccc-cccc-cccc-cccc-cccccccccccc/cancel");
    expect(new Headers(cancelInit?.headers).get("Idempotency-Key")).toBe("rem-cancel-1");
  });

  it("normalizes conflict errors on payment mutations into ApiError", async () => {
    setStoredActiveBusinessId(bizId);
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: {
            code: "allocation_exceeds_invoice",
            message: "Allocation amount exceeds invoice balance due",
          },
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      )
    );

    await expect(
      apiClient.payments.allocate(
        bizId,
        paymentId,
        { allocations: [{ invoiceId, amountMinor: 999900 }] },
        { idempotencyKey: "pay-alloc-conflict", version: 3 }
      )
    ).rejects.toMatchObject({
      code: "allocation_exceeds_invoice",
      status: 409,
    } satisfies Partial<ApiError>);
  });
});
