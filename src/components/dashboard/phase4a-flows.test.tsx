import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  AnalyticsOverviewView,
  AnalyticsRangeProvider,
} from "@/components/analytics";
import { NotificationMenu } from "@/components/layout/app-header";
import { useLivePrimaryNavigation } from "@/components/layout/use-shell-badges";
import { NotificationCenter } from "@/components/notifications";
import { ToastProvider } from "@/components/providers/toast-provider";
import { NotificationSettingsView } from "@/components/settings";
import {
  ApiError,
  apiClient,
  type DashboardSummaryData,
  type NotificationDeliveryListResponse,
  type NotificationListResponse,
  type NotificationPreferencesData,
  type OutboxEventListResponse,
  type SalesAnalyticsData,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { DashboardOverviewView } from "./dashboard-overview-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard",
}));

vi.mock("recharts", async () => {
  const actual = await vi.importActual<typeof import("recharts")>("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactNode }) => (
      <div style={{ width: 640, height: 280 }}>{children}</div>
    ),
  };
});

const bizId = "22222222-2222-2222-2222-222222222222";

const samplePeriod = {
  from: "2026-11-01T00:00:00Z",
  to: "2026-11-30T23:59:59Z",
  previousFrom: "2026-10-02T00:00:00Z",
  previousTo: "2026-10-31T23:59:59Z",
  days: 30,
};

const sampleSummary: DashboardSummaryData = {
  businessId: bizId,
  currency: "INR",
  timezone: "Asia/Kolkata",
  period: samplePeriod,
  todaySalesMinor: 450000,
  yesterdaySalesMinor: 300000,
  todaySalesGrowthPercent: 50,
  grossSalesMinor: 900000,
  previousGrossSalesMinor: 600000,
  salesGrowthPercent: 50,
  collectedMinor: 500000,
  previousCollectedMinor: 250000,
  collectedGrowthPercent: 100,
  outstandingMinor: 400000,
  overdueMinor: 150000,
  overdueInvoiceCount: 1,
  totalOrders: 6,
  pendingOrders: 4,
  completedOrders: 2,
  totalInvoices: 5,
  averageOrderValueMinor: 180000,
  totalCustomers: 12,
  newCustomers: 3,
  returningCustomers: 4,
  inventoryCostValueMinor: 300000,
  inventoryRetailValueMinor: 550000,
  lowStockCount: 1,
  outOfStockCount: 1,
  stockAlertCount: 2,
  revenueTrend: [
    {
      label: "30 Nov",
      bucketStart: "2026-11-30T00:00:00Z",
      valueMinor: 450000,
      previousValueMinor: 300000,
      collectedMinor: 250000,
      outstandingMinor: 200000,
      orderCount: 2,
      invoiceCount: 2,
    },
  ],
  topProducts: [
    {
      productId: "prod-1",
      name: "Wireless Earphones",
      sku: "SKU-001",
      category: "Audio",
      salesMinor: 450000,
      unitsSold: 3,
      availableStock: 4,
      reorderLevel: 5,
      stockStatus: "low_stock",
    },
  ],
  topCustomers: [],
  paymentMethodTotals: [{ method: "upi", amountMinor: 500000, count: 3 }],
  recentOrders: [
    {
      id: "ord-1",
      orderNumber: "ORD-101",
      customerId: "cust-1",
      customerName: "Priya Electronics",
      totalMinor: 450000,
      currency: "INR",
      status: "processing",
      paymentStatus: "partial",
      orderDate: "2026-11-30T08:00:00Z",
    },
  ],
  lowStockProducts: [
    {
      productId: "prod-1",
      name: "Wireless Earphones",
      sku: "SKU-001",
      category: "Audio",
      unit: "pcs",
      onHand: 4,
      reserved: 0,
      available: 4,
      reorderLevel: 5,
      stockStatus: "low_stock",
    },
  ],
  outstandingInvoices: [
    {
      id: "inv-1",
      invoiceNumber: "INV-2026-009",
      customerId: "cust-1",
      customerName: "Priya Electronics",
      dueDate: "2026-11-20T00:00:00Z",
      totalMinor: 450000,
      amountPaidMinor: 50000,
      balanceDueMinor: 400000,
      currency: "INR",
      status: "overdue",
    },
  ],
  insights: ["2 products are below reorder threshold."],
};

const sampleSales: SalesAnalyticsData = {
  businessId: bizId,
  currency: "INR",
  timezone: "Asia/Kolkata",
  granularity: "day",
  period: samplePeriod,
  grossSalesMinor: 900000,
  previousGrossSalesMinor: 600000,
  salesGrowthPercent: 50,
  collectedMinor: 500000,
  previousCollectedMinor: 250000,
  outstandingMinor: 400000,
  overdueMinor: 150000,
  totalOrders: 6,
  totalInvoices: 5,
  averageOrderValueMinor: 180000,
  collectionRatePercent: 55.6,
  trend: sampleSummary.revenueTrend,
  categoryBreakdown: [
    {
      category: "Audio",
      salesMinor: 900000,
      unitsSold: 6,
      sharePercent: 100,
    },
  ],
  topProducts: sampleSummary.topProducts,
  paymentMethods: sampleSummary.paymentMethodTotals,
};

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

function setAuthRole(role: "owner" | "admin" | "staff") {
  useAuthStore.setState({
    user: {
      id: "usr-1",
      email: "riya@example.com",
      fullName: "Riya Sharma",
      status: "active",
      createdAt: "2026-08-01T00:00:00Z",
      updatedAt: "2026-08-01T00:00:00Z",
    },
    memberships: [
      {
        businessId: bizId,
        businessName: "Acme Retail",
        role,
        status: "active",
      },
    ],
    activeBusinessId: bizId,
    activeBusiness: {
      businessId: bizId,
      businessName: "Acme Retail",
      role,
      status: "active",
    },
    isAuthenticated: true,
    isLoading: false,
    isInitialized: true,
  });
}

describe("Phase 4A frontend integrations", () => {
  beforeEach(() => {
    setAuthRole("owner");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders DashboardOverviewView from live backend summary, converts paise to rupees, and recovers from errors", async () => {
    const summarySpy = vi
      .spyOn(apiClient.dashboard, "summary")
      .mockRejectedValueOnce(
        new ApiError(503, {
          code: "service_unavailable",
          message: "Backend unavailable",
        })
      )
      .mockResolvedValue(sampleSummary);

    renderWithProviders(<DashboardOverviewView />);

    expect(
      await screen.findByText("Could not load dashboard overview")
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(/, Riya$/)).toBeTruthy();
    expect(screen.getByText(/Acme Retail/)).toBeTruthy();
    expect(screen.getAllByText("₹4,500").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("2 products are below reorder threshold.")).toBeTruthy();
    expect(screen.getByText("INV-2026-009 · Due 20 Nov 2026")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Date range"), {
      target: { value: "Last 7 days" },
    });

    await waitFor(() => {
      expect(summarySpy.mock.calls.length).toBeGreaterThanOrEqual(3);
    });
  });

  it("switches granularity cleanly and triggers real CSV export on AnalyticsOverviewView", async () => {
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(sampleSummary);
    const salesSpy = vi
      .spyOn(apiClient.dashboard, "sales")
      .mockResolvedValue(sampleSales);

    const createObjectUrlMock = vi.fn(() => "blob:mock-url");
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, "createObjectURL", {
      writable: true,
      configurable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      writable: true,
      configurable: true,
      value: revokeObjectUrlMock,
    });

    renderWithProviders(
      <AnalyticsRangeProvider>
        <AnalyticsOverviewView />
      </AnalyticsRangeProvider>
    );

    expect(await screen.findByText("Collected vs outstanding")).toBeTruthy();
    expect(screen.getByText("UPI (3)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Weekly" }));

    await waitFor(() => {
      expect(salesSpy).toHaveBeenCalledWith(
        bizId,
        expect.objectContaining({ granularity: "week" })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    await waitFor(() => {
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
    });
  });

  it("supports NotificationCenter filters, mark read, mark all read, and dismiss actions", async () => {
    const sampleResponse: NotificationListResponse = {
      notifications: [
        {
          id: "n-1",
          businessId: bizId,
          type: "low_stock_alert",
          category: "inventory",
          title: "Low stock alert",
          description: "Wireless Earphones dropped below 5 units.",
          href: "/inventory",
          entityType: "product",
          entityId: "prod-1",
          isRead: false,
          readAt: null,
          createdAt: "2026-11-30T10:00:00Z",
        },
      ],
      unreadCount: 1,
      nextCursor: null,
    };

    const listSpy = vi
      .spyOn(apiClient.notifications, "list")
      .mockResolvedValue(sampleResponse);
    const updateReadSpy = vi
      .spyOn(apiClient.notifications, "updateReadState")
      .mockResolvedValue({
        ...sampleResponse.notifications[0]!,
        isRead: true,
        readAt: "2026-11-30T10:05:00Z",
      });
    const markAllSpy = vi
      .spyOn(apiClient.notifications, "markAllRead")
      .mockResolvedValue({ updatedCount: 1 });
    const dismissSpy = vi
      .spyOn(apiClient.notifications, "dismiss")
      .mockResolvedValue({ message: "Notification dismissed" });

    renderWithProviders(<NotificationCenter />);

    expect(await screen.findByText("Low stock alert")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Mark read" }));
    await waitFor(() => {
      expect(updateReadSpy).toHaveBeenCalledWith(bizId, "n-1", true);
    });

    fireEvent.click(screen.getByLabelText("Unread only"));
    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith(
        bizId,
        expect.objectContaining({ unreadOnly: true })
      );
      expect(
        (screen.getByRole("button", { name: /Mark all read/i }) as HTMLButtonElement)
          .disabled
      ).toBe(false);
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Mark all read/i })
    );
    await waitFor(() => {
      expect(markAllSpy).toHaveBeenCalledWith(bizId, undefined);
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss Low stock alert" })
    );
    await waitFor(() => {
      expect(dismissSpy).toHaveBeenCalledWith(bizId, "n-1");
    });
  });

  it("enforces owner vs staff RBAC, saves WhatsApp opt-in consent, and replays dead-letter outbox jobs", async () => {
    const initialPrefs: NotificationPreferencesData = {
      businessId: bizId,
      emailEnabled: true,
      smsEnabled: false,
      whatsappEnabled: false,
      paymentRemindersEnabled: true,
      stockAlertsEnabled: true,
      orderUpdatesEnabled: true,
      weeklySummaryEnabled: false,
      notificationEmail: "owner@acme.in",
      whatsappPhone: null,
      smsPhone: null,
      whatsappOptedIn: false,
      whatsappOptedInAt: null,
      updatedAt: "2026-11-30T08:00:00Z",
    };

    const deliveriesPayload: NotificationDeliveryListResponse = {
      deliveries: [
        {
          id: "del-1",
          businessId: bizId,
          outboxEventId: "evt-1",
          sourceType: "invoice_share",
          sourceId: "inv-1",
          channel: "email",
          template: "invoice_issued",
          destinationMasked: "cu***@example.com",
          consentSource: "business_email_preference",
          status: "sent",
          provider: "resend",
          providerMessageId: "re_123",
          attempts: 1,
          lastError: null,
          sentAt: "2026-11-30T09:00:00Z",
          createdAt: "2026-11-30T09:00:00Z",
          updatedAt: "2026-11-30T09:00:00Z",
        },
      ],
      nextCursor: null,
    };

    const outboxPayload: OutboxEventListResponse = {
      events: [
        {
          id: "evt-dlq",
          businessId: bizId,
          aggregateType: "payment_reminder",
          aggregateId: "rem-1",
          eventType: "payment.reminder.due",
          status: "dead_letter",
          attempts: 5,
          lastError: "rate limited",
          availableAt: "2026-11-30T09:00:00Z",
          lockedAt: null,
          processedAt: null,
          createdAt: "2026-11-30T08:45:00Z",
        },
      ],
      nextCursor: null,
    };

    vi.spyOn(apiClient.notificationPreferences, "get").mockResolvedValue(
      initialPrefs
    );
    const updatePrefsSpy = vi
      .spyOn(apiClient.notificationPreferences, "update")
      .mockResolvedValue({
        ...initialPrefs,
        whatsappEnabled: true,
        whatsappPhone: "+919876543210",
        whatsappOptedIn: true,
        whatsappOptedInAt: "2026-11-30T11:00:00Z",
      });
    vi.spyOn(apiClient.notificationDeliveries, "list").mockResolvedValue(
      deliveriesPayload
    );
    vi.spyOn(apiClient.outbox, "list").mockResolvedValue(outboxPayload);
    const replaySpy = vi
      .spyOn(apiClient.outbox, "replay")
      .mockResolvedValue({
        ...outboxPayload.events[0]!,
        status: "pending",
        attempts: 0,
        lastError: null,
      });

    renderWithProviders(<NotificationSettingsView />);

    expect(await screen.findByText(/To cu\*\*\*@example\.com/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText("SMS phone"), {
      target: { value: "123" },
    });
    fireEvent.click(screen.getByLabelText("SMS notifications"));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));
    expect(
      await screen.findByText("SMS phone must be between 7 and 30 characters.")
    ).toBeTruthy();

    fireEvent.change(screen.getByLabelText("SMS phone"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("WhatsApp phone"), {
      target: { value: "+919876543210" },
    });
    fireEvent.click(screen.getByLabelText("WhatsApp notifications"));
    fireEvent.click(screen.getByLabelText("WhatsApp opt-in consent confirmed"));
    fireEvent.click(screen.getByRole("button", { name: "Save preferences" }));

    await waitFor(() => {
      expect(updatePrefsSpy).toHaveBeenCalledWith(
        bizId,
        expect.objectContaining({
          smsEnabled: true,
          whatsappEnabled: true,
          whatsappPhone: "+919876543210",
          whatsappOptedIn: true,
          smsPhone: null,
        })
      );
    });

    fireEvent.click(screen.getByRole("button", { name: "Retry delivery" }));
    await waitFor(() => {
      expect(replaySpy).toHaveBeenCalledWith(bizId, "evt-dlq");
    });

    cleanup();
    setAuthRole("staff");
    renderWithProviders(<NotificationSettingsView />);

    expect(
      await screen.findByText("View-only access (staff)")
    ).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Save preferences" })
    ).toBeNull();
    expect(screen.queryByText("External delivery logs")).toBeNull();
  });

  it("populates header bell and navigation badges with live counts instead of static mock numbers", async () => {
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(sampleSummary);
    vi.spyOn(apiClient.notifications, "list").mockResolvedValue({
      notifications: [
        {
          id: "n-live",
          businessId: bizId,
          type: "low_stock_alert",
          category: "inventory",
          title: "Low stock: Earphones",
          description: "Reorder threshold reached",
          href: "/inventory",
          entityType: "product",
          entityId: "prod-1",
          isRead: false,
          readAt: null,
          createdAt: "2026-11-30T10:00:00Z",
        },
      ],
      unreadCount: 3,
      nextCursor: null,
    });

    function ShellProbe() {
      const nav = useLivePrimaryNavigation();
      return (
        <div>
          <NotificationMenu />
          <ul>
            {nav
              .filter((item) => item.badge)
              .map((item) => (
                <li key={item.href}>{`${item.label}:${item.badge}`}</li>
              ))}
          </ul>
        </div>
      );
    }

    renderWithProviders(<ShellProbe />);

    expect(await screen.findByText("Inventory:2")).toBeTruthy();
    expect(screen.getByText("Orders:4")).toBeTruthy();
    expect(screen.getByText("Notifications:3")).toBeTruthy();
    expect(
      screen.getByRole("button", {
        name: "Open notifications, 3 unread",
      })
    ).toBeTruthy();
  });
});
