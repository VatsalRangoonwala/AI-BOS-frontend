import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/providers/toast-provider";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Order, Product } from "@/types";
import { OrderActions } from "./order-actions";
import { OrderBuilder } from "./order-builder";
import { OrderExplorer } from "./order-explorer";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  usePathname: () => "/orders",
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

describe("Orders UI integration components", () => {
  const bizId = "22222222-2222-2222-2222-222222222222";

  beforeEach(() => {
    pushMock.mockReset();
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

  it("OrderExplorer renders empty state when backend returns 0 orders (no mock fallback)", async () => {
    vi.spyOn(apiClient.orders, "list").mockResolvedValueOnce({
      orders: [],
      nextCursor: null,
    });

    renderWithProviders(<OrderExplorer />);

    await waitFor(() => {
      expect(screen.getByText("No orders yet")).toBeTruthy();
    });
    expect(screen.queryByText("ORD-2042")).toBeNull();
  });

  it("OrderExplorer renders explicit ErrorState when backend fails", async () => {
    vi.spyOn(apiClient.orders, "list").mockRejectedValueOnce(
      new ApiError(503, {
        code: "dependency_unavailable",
        message: "Database unavailable",
        requestId: "req-fail-1",
      })
    );

    renderWithProviders(<OrderExplorer />);

    await waitFor(() => {
      expect(screen.getByText("Unable to load orders")).toBeTruthy();
    });
    expect(screen.getByText(/Database unavailable/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("OrderActions shows valid transitions and confirms with Idempotency-Key + If-Match", async () => {
    const draftOrder: Order = {
      id: "ord-1",
      businessId: bizId,
      orderNumber: "ORD-1001",
      customerId: "cus-1",
      customerName: "Rahul Verma",
      items: [],
      subtotal: 1500,
      discount: 0,
      total: 1500,
      paymentStatus: "unpaid",
      status: "draft",
      orderDate: "2026-08-01T00:00:00Z",
      version: 4,
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    };

    const confirmSpy = vi.spyOn(apiClient.orders, "confirm").mockResolvedValueOnce({
      id: "ord-1",
      businessId: bizId,
      customerId: "cus-1",
      customerName: "Rahul Verma",
      orderNumber: "ORD-1001",
      status: "confirmed",
      paymentStatus: "unpaid",
      subtotalMinor: 150000,
      discountMinor: 0,
      totalMinor: 150000,
      currency: "INR",
      source: "web",
      orderDate: "2026-08-01T00:00:00Z",
      version: 5,
      items: [],
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:01:00Z",
    });

    renderWithProviders(<OrderActions order={draftOrder} />);

    expect(screen.queryByRole("button", { name: "Complete order" })).toBeNull();
    const confirmBtn = screen.getByRole("button", { name: "Confirm order" });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledTimes(1);
    });
    const [calledBiz, calledOrderId, calledOpts] = confirmSpy.mock.calls[0];
    expect(calledBiz).toBe(bizId);
    expect(calledOrderId).toBe("ord-1");
    expect(calledOpts?.version).toBe(4);
    expect(calledOpts?.idempotencyKey).toBeTruthy();
  });

  it("OrderBuilder locks catalog unit prices and submits real order creation", async () => {
    const customers: Customer[] = [
      {
        id: "44444444-4444-4444-4444-444444444444",
        businessId: bizId,
        fullName: "Rahul Verma",
        mobile: "+919876543210",
        city: "Mumbai",
        openingBalance: 0,
        totalPurchases: 0,
        totalPaid: 0,
        outstandingBalance: 0,
        status: "active",
        createdAt: "2026-08-01T00:00:00Z",
        lastTransactionAt: null,
      },
    ];
    const products: Product[] = [
      {
        id: "11111111-1111-1111-1111-111111111111",
        businessId: bizId,
        name: "Boat Earphones",
        sku: "BOAT-1",
        category: "Audio",
        description: "",
        purchasePrice: 900,
        sellingPrice: 1500,
        currentStock: 10,
        onHand: 10,
        reserved: 6,
        availableStock: 4,
        lowStockThreshold: 5,
        stockStatus: "low_stock",
        unit: "piece",
        createdAt: "2026-08-01T00:00:00Z",
        updatedAt: "2026-08-01T00:00:00Z",
      },
    ];

    const createSpy = vi.spyOn(apiClient.orders, "create").mockResolvedValueOnce({
      id: "ord-new-1",
      businessId: bizId,
      customerId: customers[0].id,
      customerName: "Rahul Verma",
      orderNumber: "ORD-1001",
      status: "pending",
      paymentStatus: "unpaid",
      subtotalMinor: 150000,
      discountMinor: 0,
      totalMinor: 150000,
      currency: "INR",
      source: "web",
      orderDate: "2026-08-01T00:00:00Z",
      version: 1,
      items: [],
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    });

    renderWithProviders(<OrderBuilder customers={customers} products={products} />);

    // Catalog price input is readOnly and available stock shows 4 available (6 reserved)
    const priceInput = screen.getByLabelText("Unit price") as HTMLInputElement;
    expect(priceInput.readOnly).toBe(true);
    expect(screen.getByText(/4 pieces available \(6 reserved\)/)).toBeTruthy();

    // Select customer via SearchableSelect trigger
    fireEvent.click(screen.getByRole("button", { name: /Customer: Select a customer/i }));
    fireEvent.click(screen.getByText("Rahul Verma"));

    fireEvent.click(screen.getByRole("button", { name: "Create order" }));

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledTimes(1);
    });
    const [calledBiz, calledBody, calledOpts] = createSpy.mock.calls[0];
    expect(calledBiz).toBe(bizId);
    expect(calledBody.customerId).toBe(customers[0].id);
    expect(calledBody.orderNumber).toBeUndefined();
    expect(calledBody.items).toEqual([{ productId: products[0].id, quantity: 1, discountMinor: 0 }]);
    expect(calledOpts?.idempotencyKey).toBeTruthy();
    expect(pushMock).toHaveBeenCalledWith("/orders/ord-new-1");
  });
});
