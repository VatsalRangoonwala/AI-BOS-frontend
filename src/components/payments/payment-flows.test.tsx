import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CustomerDetailView } from "@/components/customers";
import {
  PaymentForm,
  PaymentHistoryView,
  ReminderManager,
  type ReminderView,
} from "@/components/payments";
import { ToastProvider } from "@/components/providers/toast-provider";
import {
  ApiError,
  apiClient,
  type BackendCustomer,
  type BackendInvoice,
  type BackendPayment,
  type CustomerLedgerSummary,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Invoice } from "@/types";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/payments",
}));

function renderWithProviders(ui: ReactNode) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>
  );
}

describe("Payments, reminders & customer ledger UI integration", () => {
  const bizId = "22222222-2222-2222-2222-222222222222";
  const customerId = "44444444-4444-4444-4444-444444444444";
  const invoiceId = "77777777-7777-7777-7777-777777777777";
  const paymentId = "99999999-9999-9999-9999-999999999999";

  const sampleCustomer: Customer = {
    id: customerId,
    businessId: bizId,
    fullName: "Asha Kirana",
    mobile: "+919876543210",
    city: "Pune",
    openingBalance: 0,
    totalPurchases: 3000,
    totalPaid: 1000,
    outstandingBalance: 2000,
    status: "active",
    createdAt: "2026-11-01T00:00:00Z",
    lastTransactionAt: "2026-12-01T10:00:00Z",
  };

  const sampleOpenInvoice: Invoice = {
    id: invoiceId,
    businessId: bizId,
    customerId,
    customerName: "Asha Kirana",
    invoiceNumber: "INV-1001",
    status: "sent",
    deliveryStatus: "sent",
    invoiceDate: "2026-12-01T00:00:00Z",
    dueDate: "2026-12-10T00:00:00Z",
    items: [],
    subtotal: 2000,
    discount: 0,
    taxRate: 0,
    taxAmount: 0,
    total: 2000,
    amountPaid: 0,
    balanceDue: 2000,
    version: 1,
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T01:00:00Z",
  };

  const sampleBackendInvoice: BackendInvoice = {
    id: invoiceId,
    businessId: bizId,
    customerId,
    customerName: "Asha Kirana",
    orderId: null,
    invoiceNumber: "INV-1001",
    billingAddress: "Pune",
    status: "sent",
    deliveryStatus: "sent",
    invoiceDate: "2026-12-01T00:00:00Z",
    dueDate: "2026-12-10T00:00:00Z",
    issuedAt: "2026-12-01T01:00:00Z",
    voidedAt: null,
    reference: null,
    notes: null,
    subtotalMinor: 200000,
    discountMinor: 0,
    taxRateBasisPoints: 0,
    taxAmountMinor: 0,
    totalMinor: 200000,
    amountPaidMinor: 0,
    balanceDueMinor: 200000,
    currency: "INR",
    pdfFileId: null,
    version: 1,
    items: [],
    createdAt: "2026-12-01T00:00:00Z",
    updatedAt: "2026-12-01T01:00:00Z",
  };

  const sampleBackendPayment: BackendPayment = {
    id: paymentId,
    businessId: bizId,
    customerId,
    customerName: "Asha Kirana",
    paymentNumber: "PAY-1001",
    amountMinor: 200000,
    allocatedMinor: 0,
    unallocatedMinor: 200000,
    currency: "INR",
    method: "cash",
    status: "completed",
    receivedAt: "2026-12-02T00:00:00Z",
    reference: null,
    notes: "Advance payment",
    recordedBy: "11111111-1111-1111-1111-111111111111",
    recordedByName: "Rohan",
    version: 2,
    allocations: [],
    createdAt: "2026-12-02T00:00:00Z",
    updatedAt: "2026-12-02T00:00:00Z",
  };

  beforeEach(() => {
    pushMock.mockReset();
    useAuthStore.setState({
      activeBusinessId: bizId,
      isInitialized: true,
      isAuthenticated: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("submits PaymentForm with rupee-to-paise conversion and Idempotency-Key", async () => {
    const createSpy = vi
      .spyOn(apiClient.payments, "create")
      .mockResolvedValueOnce(sampleBackendPayment);

    renderWithProviders(
      <PaymentForm
        customers={[sampleCustomer]}
        defaultCustomerId={customerId}
        defaultInvoiceId={invoiceId}
        invoices={[sampleOpenInvoice]}
      />
    );

    const methodSelect = screen.getByLabelText(/payment method/i);
    fireEvent.change(methodSelect, { target: { value: "cash" } });

    const amountInput = screen.getByLabelText(/amount received/i);
    fireEvent.change(amountInput, { target: { value: "1250" } });

    fireEvent.click(screen.getByRole("button", { name: /review payment/i }));

    const confirmBtn = await screen.findByRole("button", { name: /record payment/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });

    const [calledBizId, payload, options] = createSpy.mock.calls[0]!;
    expect(calledBizId).toBe(bizId);
    expect(payload.customerId).toBe(customerId);
    expect(payload.invoiceId).toBe(invoiceId);
    expect(payload.amountMinor).toBe(125000);
    expect(payload.method).toBe("cash");
    expect(options?.idempotencyKey).toBeTruthy();
    expect(pushMock).toHaveBeenCalledWith(`/invoices/${invoiceId}`);
  });

  it("supports allocating unallocated payment credit across open invoices", async () => {
    vi.spyOn(apiClient.payments, "list").mockResolvedValue({
      payments: [sampleBackendPayment],
      nextCursor: null,
    });
    vi.spyOn(apiClient.invoices, "list").mockResolvedValue({
      invoices: [sampleBackendInvoice],
      nextCursor: null,
    });
    const allocateSpy = vi.spyOn(apiClient.payments, "allocate").mockResolvedValueOnce({
      ...sampleBackendPayment,
      allocatedMinor: 150000,
      unallocatedMinor: 50000,
      version: 3,
      allocations: [
        {
          id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
          paymentId,
          invoiceId,
          invoiceNumber: "INV-1001",
          amountMinor: 150000,
          createdAt: "2026-12-02T01:00:00Z",
        },
      ],
    });

    renderWithProviders(<PaymentHistoryView />);

    const allocateButtons = await screen.findAllByRole("button", { name: /^allocate$/i });
    fireEvent.click(allocateButtons[0]!);

    const allocInput = await screen.findByLabelText(/allocate amount for inv-1001/i);
    fireEvent.change(allocInput, { target: { value: "1500" } });

    fireEvent.click(screen.getByRole("button", { name: /apply allocation/i }));

    await waitFor(() => {
      expect(allocateSpy).toHaveBeenCalledTimes(1);
    });

    expect(allocateSpy).toHaveBeenCalledWith(
      bizId,
      paymentId,
      { allocations: [{ invoiceId, amountMinor: 150000 }] },
      expect.objectContaining({ version: 2, idempotencyKey: expect.any(String) })
    );
  });

  it("renders error state without mock fallback when payment history fails", async () => {
    vi.spyOn(apiClient.payments, "list").mockRejectedValueOnce(
      new ApiError(500, { code: "database_error", message: "Backend unavailable" })
    );

    renderWithProviders(<PaymentHistoryView />);

    expect(await screen.findByText(/unable to load payments/i)).toBeTruthy();
    expect(screen.getByText(/backend unavailable/i)).toBeTruthy();
  });

  it("cancels scheduled reminders via apiClient.paymentReminders.cancel", async () => {
    const cancelSpy = vi.spyOn(apiClient.paymentReminders, "cancel").mockResolvedValueOnce({
      id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
      businessId: bizId,
      customerId,
      customerName: "Asha Kirana",
      invoiceId,
      invoiceNumber: "INV-1001",
      outstandingMinor: 200000,
      dueDate: "2026-12-10T00:00:00Z",
      channel: "whatsapp",
      status: "cancelled",
      lastSentAt: null,
      scheduledFor: "2026-12-08T04:30:00Z",
      message: "Friendly reminder",
      createdAt: "2026-12-01T10:00:00Z",
      updatedAt: "2026-12-02T10:00:00Z",
    });

    const reminders: ReminderView[] = [
      {
        id: "cccccccc-cccc-cccc-cccc-cccccccccccc",
        customerId,
        customerName: "Asha Kirana",
        mobile: "+919876543210",
        invoiceId,
        invoiceNumber: "INV-1001",
        outstandingAmount: 2000,
        dueDate: "2026-12-10T00:00:00Z",
        channel: "whatsapp",
        status: "scheduled",
        lastSentAt: null,
        scheduledFor: "2026-12-08T04:30:00Z",
        message: "Friendly reminder",
      },
    ];

    renderWithProviders(<ReminderManager reminders={reminders} />);

    const cancelButtons = screen.getAllByRole("button", { name: /^cancel$/i });
    fireEvent.click(cancelButtons[0]!);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledTimes(1);
    });
    expect(cancelSpy).toHaveBeenCalledWith(
      bizId,
      "cccccccc-cccc-cccc-cccc-cccccccccccc",
      expect.objectContaining({ idempotencyKey: expect.any(String) })
    );
  });

  it("renders CustomerDetailView with live ledger entries and payments", async () => {
    const backendCustomer: BackendCustomer = {
      id: customerId,
      businessId: bizId,
      name: "Asha Kirana",
      phone: "+919876543210",
      email: "asha@example.com",
      address: "Pune",
      archivedAt: null,
      totalBilledMinor: 300000,
      totalPaidMinor: 100000,
      outstandingMinor: 200000,
      lastTransactionAt: "2026-12-02T00:00:00Z",
      createdAt: "2026-11-01T00:00:00Z",
      updatedAt: "2026-12-02T00:00:00Z",
    };

    const ledgerSummary: CustomerLedgerSummary = {
      customerId,
      totalBilledMinor: 300000,
      totalPaidMinor: 100000,
      allocatedMinor: 0,
      unallocatedCreditMinor: 100000,
      outstandingMinor: 200000,
      overdueMinor: 0,
      currency: "INR",
      lastTransactionAt: "2026-12-02T00:00:00Z",
      entries: [
        {
          id: "entry-1",
          businessId: bizId,
          customerId,
          transactionType: "invoice",
          date: "2026-12-01T00:00:00Z",
          description: "Invoice INV-1001",
          referenceId: invoiceId,
          referenceNumber: "INV-1001",
          debitMinor: 300000,
          creditMinor: 0,
          runningBalanceMinor: 300000,
        },
        {
          id: "entry-2",
          businessId: bizId,
          customerId,
          transactionType: "payment",
          date: "2026-12-02T00:00:00Z",
          description: "Cash payment received",
          referenceId: paymentId,
          referenceNumber: "PAY-1001",
          debitMinor: 0,
          creditMinor: 100000,
          runningBalanceMinor: 200000,
        },
      ],
    };

    vi.spyOn(apiClient.customers, "get").mockResolvedValueOnce(backendCustomer);
    vi.spyOn(apiClient.customers, "getLedger").mockResolvedValueOnce(ledgerSummary);
    vi.spyOn(apiClient.invoices, "list").mockResolvedValueOnce({
      invoices: [sampleBackendInvoice],
      nextCursor: null,
    });
    vi.spyOn(apiClient.orders, "list").mockResolvedValueOnce({
      orders: [],
      nextCursor: null,
    });
    vi.spyOn(apiClient.payments, "list").mockResolvedValueOnce({
      payments: [sampleBackendPayment],
      nextCursor: null,
    });

    renderWithProviders(<CustomerDetailView customerId={customerId} />);

    expect(await screen.findByRole("heading", { name: /asha kirana/i })).toBeTruthy();
    expect(screen.getByText(/unallocated credit/i)).toBeTruthy();

    const ledgerTab = screen.getByRole("tab", { name: /^ledger$/i });
    fireEvent.mouseDown(ledgerTab, { button: 0 });
    fireEvent.click(ledgerTab);
    expect((await screen.findAllByText("Cash payment received")).length).toBeGreaterThan(0);

    const paymentsTab = screen.getByRole("tab", { name: /^payments$/i });
    fireEvent.mouseDown(paymentsTab, { button: 0 });
    fireEvent.click(paymentsTab);
    expect(await screen.findByText("PAY-1001")).toBeTruthy();
  });
});
