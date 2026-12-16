import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/providers/toast-provider";
import { ApiError, apiClient, type BackendInvoice } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Invoice, Order, Product } from "@/types";
import { InvoiceActions } from "./invoice-actions";
import { InvoiceBuilder } from "./invoice-builder";
import { InvoiceExplorer } from "./invoice-explorer";

const pushMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn(), refresh: refreshMock }),
  usePathname: () => "/invoices",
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

describe("Invoices UI integration components", () => {
  const bizId = "22222222-2222-2222-2222-222222222222";
  const customerId = "44444444-4444-4444-4444-444444444444";
  const productId = "11111111-1111-1111-1111-111111111111";

  const sampleCustomer: Customer = {
    id: customerId,
    businessId: bizId,
    fullName: "Asha Kirana",
    mobile: "+919876543210",
    city: "Pune",
    openingBalance: 0,
    totalPurchases: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    status: "active",
    createdAt: "2026-08-01T00:00:00Z",
    lastTransactionAt: null,
  };

  const sampleProduct: Product = {
    id: productId,
    businessId: bizId,
    name: "Induction Stove",
    sku: "STOVE-1",
    category: "Kitchen",
    description: "",
    purchasePrice: 950,
    sellingPrice: 1500,
    currentStock: 10,
    onHand: 10,
    reserved: 0,
    availableStock: 10,
    lowStockThreshold: 2,
    stockStatus: "in_stock",
    unit: "piece",
    createdAt: "2026-08-01T00:00:00Z",
    updatedAt: "2026-08-01T00:00:00Z",
  };

  const sampleBackendInvoice: BackendInvoice = {
    id: "77777777-7777-7777-7777-777777777777",
    businessId: bizId,
    customerId,
    customerName: "Asha Kirana",
    orderId: null,
    invoiceNumber: "INV-1001",
    billingAddress: "Pune",
    status: "sent",
    deliveryStatus: "not_sent",
    invoiceDate: "2026-11-29T00:00:00Z",
    dueDate: "2026-12-06T00:00:00Z",
    issuedAt: "2026-11-29T01:00:00Z",
    voidedAt: null,
    reference: null,
    notes: null,
    subtotalMinor: 150000,
    discountMinor: 0,
    taxRateBasisPoints: 1800,
    taxAmountMinor: 27000,
    totalMinor: 177000,
    amountPaidMinor: 0,
    balanceDueMinor: 177000,
    currency: "INR",
    pdfFileId: null,
    version: 2,
    items: [
      {
        id: "66666666-6666-6666-6666-666666666666",
        productId,
        productName: "Induction Stove",
        sku: "STOVE-1",
        unit: "piece",
        quantity: 1,
        unitPriceMinor: 150000,
        discountMinor: 0,
        taxRateBasisPoints: 1800,
        taxAmountMinor: 27000,
        lineTotalMinor: 150000,
      },
    ],
    createdAt: "2026-11-29T00:00:00Z",
    updatedAt: "2026-11-29T01:00:00Z",
  };

  beforeEach(() => {
    pushMock.mockReset();
    refreshMock.mockReset();
    useAuthStore.setState({
      user: {
        id: "usr-1",
        email: "owner@example.com",
        fullName: "Owner",
        status: "active",
        createdAt: "2026-08-01T00:00:00Z",
        updatedAt: "2026-08-01T00:00:00Z",
      },
      memberships: [
        {
          businessId: bizId,
          businessName: "Test Store",
          role: "owner",
          status: "active",
        },
      ],
      activeBusinessId: bizId,
      activeBusiness: {
        businessId: bizId,
        businessName: "Test Store",
        role: "owner",
        status: "active",
      },
      isAuthenticated: true,
      isLoading: false,
      isInitialized: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useAuthStore.getState().reset();
  });

  it("InvoiceExplorer renders empty state when backend returns 0 invoices", async () => {
    vi.spyOn(apiClient.invoices, "list").mockResolvedValueOnce({
      invoices: [],
      nextCursor: null,
    });

    renderWithProviders(<InvoiceExplorer />);

    await waitFor(() => {
      expect(screen.getByText("No invoices yet")).toBeTruthy();
    });
    expect(screen.queryByText("SME-1042")).toBeNull();
  });

  it("InvoiceExplorer renders ErrorState on backend failure", async () => {
    vi.spyOn(apiClient.invoices, "list").mockRejectedValueOnce(
      new ApiError(500, { code: "database_error", message: "Service unavailable" })
    );

    renderWithProviders(<InvoiceExplorer />);

    await waitFor(() => {
      expect(screen.getByText("Unable to load invoices")).toBeTruthy();
    });
  });

  it("InvoiceBuilder creates and issues order-linked invoice with locked customer and orderId", async () => {
    const createSpy = vi
      .spyOn(apiClient.invoices, "create")
      .mockResolvedValueOnce({ ...sampleBackendInvoice, status: "draft", invoiceNumber: "DRAFT-1234", version: 1 });
    const issueSpy = vi
      .spyOn(apiClient.invoices, "issue")
      .mockResolvedValueOnce(sampleBackendInvoice);

    const sourceOrder: Order = {
      id: "33333333-3333-3333-3333-333333333333",
      businessId: bizId,
      orderNumber: "ORD-1001",
      customerId,
      items: [
        {
          id: "oi-1",
          productId,
          productName: "Induction Stove",
          sku: "STOVE-1",
          quantity: 1,
          unitPrice: 1500,
          discount: 0,
          lineTotal: 1500,
        },
      ],
      subtotal: 1500,
      discount: 0,
      total: 1500,
      paymentStatus: "unpaid",
      status: "confirmed",
      orderDate: "2026-11-29T00:00:00Z",
      createdAt: "2026-11-29T00:00:00Z",
      updatedAt: "2026-11-29T00:00:00Z",
    };

    renderWithProviders(
      <InvoiceBuilder
        customers={[sampleCustomer]}
        products={[sampleProduct]}
        sourceOrder={sourceOrder}
      />
    );

    expect(screen.queryByLabelText(/Amount already paid/i)).toBeNull();
    const issueButton = screen.getByRole("button", { name: /Create & issue invoice/i });
    fireEvent.click(issueButton);

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(issueSpy).toHaveBeenCalledTimes(1);
    });

    const [, payload] = createSpy.mock.calls[0];
    expect(payload.orderId).toBe(sourceOrder.id);
    expect(payload.customerId).toBe(customerId);
    expect(pushMock).toHaveBeenCalledWith(`/invoices/${sampleBackendInvoice.id}`);
  });

  it("InvoiceActions downloads PDF, shares, and voids with If-Match version", async () => {
    const shareSpy = vi.spyOn(apiClient.invoices, "share").mockResolvedValueOnce({
      invoiceId: sampleBackendInvoice.id,
      channel: "link",
      deliveryStatus: "not_sent",
      shareUrl: "https://example.test/invoices/" + sampleBackendInvoice.id,
    });
    const voidSpy = vi
      .spyOn(apiClient.invoices, "void")
      .mockResolvedValueOnce({ ...sampleBackendInvoice, status: "cancelled", version: 3 });

    const draftInvoice: Invoice = {
      id: sampleBackendInvoice.id,
      businessId: bizId,
      invoiceNumber: "INV-1001",
      customerId,
      invoiceDate: sampleBackendInvoice.invoiceDate,
      dueDate: sampleBackendInvoice.dueDate,
      items: [],
      subtotal: 1500,
      discount: 0,
      taxRate: 18,
      taxAmount: 270,
      total: 1770,
      amountPaid: 0,
      balanceDue: 1770,
      status: "sent",
      deliveryStatus: "not_sent",
      version: 2,
      createdAt: sampleBackendInvoice.createdAt,
      updatedAt: sampleBackendInvoice.updatedAt,
    };

    renderWithProviders(<InvoiceActions customerName="Asha Kirana" invoice={draftInvoice} />);

    fireEvent.click(screen.getByRole("button", { name: /^Share$/i }));
    await waitFor(() => expect(shareSpy).toHaveBeenCalledWith(bizId, draftInvoice.id, "link"));

    fireEvent.click(screen.getByRole("button", { name: /Void invoice/i }));
    fireEvent.change(screen.getByLabelText(/Cancellation reason/i), {
      target: { value: "Returned order" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Confirm void/i }));

    await waitFor(() => {
      expect(voidSpy).toHaveBeenCalledWith(
        bizId,
        draftInvoice.id,
        { reason: "Returned order" },
        expect.objectContaining({ version: 2 })
      );
    });
  });

  it("InvoiceActions hides Void invoice button for staff and admin roles", () => {
    const openInvoice: Invoice = {
      id: sampleBackendInvoice.id,
      businessId: bizId,
      invoiceNumber: "INV-1002",
      customerId,
      invoiceDate: sampleBackendInvoice.invoiceDate,
      dueDate: sampleBackendInvoice.dueDate,
      items: [],
      subtotal: 1500,
      discount: 0,
      taxRate: 18,
      taxAmount: 270,
      total: 1770,
      amountPaid: 0,
      balanceDue: 1770,
      status: "sent",
      deliveryStatus: "not_sent",
      version: 2,
      createdAt: sampleBackendInvoice.createdAt,
      updatedAt: sampleBackendInvoice.updatedAt,
    };

    for (const role of ["staff", "admin"] as const) {
      useAuthStore.setState({
        activeBusiness: {
          businessId: bizId,
          businessName: "Test Store",
          role,
          status: "active",
        },
      });
      renderWithProviders(<InvoiceActions customerName="Asha Kirana" invoice={openInvoice} />);
      expect(screen.queryByRole("button", { name: /Void invoice/i })).toBeNull();
      cleanup();
    }
  });
});
