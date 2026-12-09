import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient, toFrontendNotification } from "./api-client";

const samplePeriod = {
  from: "2026-11-01T00:00:00Z",
  to: "2026-11-30T23:59:59Z",
  previousFrom: "2026-10-02T00:00:00Z",
  previousTo: "2026-10-31T23:59:59Z",
  days: 30,
};

const sampleTrendPoint = {
  label: "30 Nov",
  bucketStart: "2026-11-30T00:00:00Z",
  valueMinor: 450000,
  previousValueMinor: 300000,
  collectedMinor: 200000,
  outstandingMinor: 250000,
  orderCount: 2,
  invoiceCount: 1,
};

function okJson(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("apiClient Phase 4A", () => {
  it("requests dashboard summary, sales, inventory, and customer analytics with encoded query params", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJson({
          businessId: "biz-1",
          currency: "INR",
          timezone: "Asia/Kolkata",
          period: samplePeriod,
          todaySalesMinor: 450000,
          yesterdaySalesMinor: 0,
          todaySalesGrowthPercent: 100,
          grossSalesMinor: 900000,
          previousGrossSalesMinor: 600000,
          salesGrowthPercent: 50,
          collectedMinor: 200000,
          previousCollectedMinor: 100000,
          collectedGrowthPercent: 100,
          outstandingMinor: 700000,
          overdueMinor: 150000,
          overdueInvoiceCount: 1,
          totalOrders: 3,
          pendingOrders: 1,
          completedOrders: 2,
          totalInvoices: 2,
          averageOrderValueMinor: 450000,
          totalCustomers: 10,
          newCustomers: 2,
          returningCustomers: 3,
          inventoryCostValueMinor: 360000,
          inventoryRetailValueMinor: 600000,
          lowStockCount: 1,
          outOfStockCount: 1,
          stockAlertCount: 2,
          revenueTrend: [sampleTrendPoint],
          topProducts: [],
          topCustomers: [],
          paymentMethodTotals: [{ method: "upi", amountMinor: 200000, count: 1 }],
          recentOrders: [],
          lowStockProducts: [],
          outstandingInvoices: [],
          insights: ["Collection via UPI leads this period."],
        })
      )
      .mockResolvedValueOnce(
        okJson({
          businessId: "biz-1",
          currency: "INR",
          timezone: "Asia/Kolkata",
          granularity: "week",
          period: samplePeriod,
          grossSalesMinor: 900000,
          previousGrossSalesMinor: 600000,
          salesGrowthPercent: 50,
          collectedMinor: 200000,
          previousCollectedMinor: 100000,
          outstandingMinor: 700000,
          overdueMinor: 150000,
          totalOrders: 3,
          totalInvoices: 2,
          averageOrderValueMinor: 450000,
          collectionRatePercent: 22.2,
          trend: [sampleTrendPoint],
          categoryBreakdown: [
            {
              category: "Audio",
              salesMinor: 900000,
              unitsSold: 6,
              sharePercent: 100,
            },
          ],
          topProducts: [],
          paymentMethods: [],
        })
      )
      .mockResolvedValueOnce(
        okJson({
          businessId: "biz-1",
          currency: "INR",
          period: samplePeriod,
          totalProducts: 4,
          healthyStockCount: 2,
          lowStockCount: 1,
          outOfStockCount: 1,
          fastMovingCount: 2,
          totalOnHand: 25,
          totalReserved: 2,
          totalAvailable: 23,
          costValueMinor: 360000,
          retailValueMinor: 600000,
          byCategory: [],
          items: [],
        })
      )
      .mockResolvedValueOnce(
        okJson({
          businessId: "biz-1",
          currency: "INR",
          timezone: "Asia/Kolkata",
          period: samplePeriod,
          totalCustomers: 10,
          activeCustomers: 5,
          newCustomers: 2,
          returningCustomers: 3,
          totalBilledMinor: 900000,
          totalPaidMinor: 200000,
          outstandingMinor: 700000,
          overdueMinor: 150000,
          unallocatedCreditMinor: 50000,
          acquisitionTrend: [
            {
              label: "30 Nov",
              bucketStart: "2026-11-30T00:00:00Z",
              newCustomers: 2,
              returningCustomers: 1,
            },
          ],
          topCustomers: [],
        })
      );

    vi.stubGlobal("fetch", fetchMock);

    const summary = await apiClient.dashboard.summary("biz-1", {
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(summary.todaySalesGrowthPercent).toBe(100);
    expect(summary.collectedGrowthPercent).toBe(100);
    expect(summary.revenueTrend[0]?.outstandingMinor).toBe(250000);

    const sales = await apiClient.dashboard.sales("biz-1", {
      granularity: "week",
      from: "2026-11-01",
      to: "2026-11-30",
    });
    expect(sales.granularity).toBe("week");
    expect(sales.categoryBreakdown[0]?.sharePercent).toBe(100);

    const inv = await apiClient.dashboard.inventory("biz-1", { limit: 25 });
    expect(inv.fastMovingCount).toBe(2);

    const cust = await apiClient.dashboard.customers("biz-1", { limit: 15 });
    expect(cust.unallocatedCreditMinor).toBe(50000);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/backend/api/v1/businesses/biz-1/dashboard/summary?from=2026-11-01&to=2026-11-30",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/backend/api/v1/businesses/biz-1/dashboard/sales?granularity=week&from=2026-11-01&to=2026-11-30",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/backend/api/v1/businesses/biz-1/dashboard/inventory?limit=25",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "/api/backend/api/v1/businesses/biz-1/dashboard/customers?limit=15",
      expect.any(Object)
    );
  });

  it("handles notifications list, read-state updates, mark-all-read, and dismiss", async () => {
    const sampleNotification = {
      id: "notif-1",
      businessId: "biz-1",
      type: "low_stock_alert" as const,
      category: "inventory" as const,
      title: "Low stock alert",
      description: "Wireless Earphones only has 4 units left",
      href: "/inventory",
      entityType: "product",
      entityId: "prod-1",
      isRead: false,
      readAt: null,
      createdAt: "2026-11-30T10:00:00Z",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJson({
          notifications: [sampleNotification],
          unreadCount: 3,
          nextCursor: "cursor-2",
        })
      )
      .mockResolvedValueOnce(
        okJson({
          ...sampleNotification,
          isRead: true,
          readAt: "2026-11-30T10:05:00Z",
        })
      )
      .mockResolvedValueOnce(okJson({ updatedCount: 3 }))
      .mockResolvedValueOnce(okJson({ message: "Notification dismissed" }));

    vi.stubGlobal("fetch", fetchMock);

    const listed = await apiClient.notifications.list("biz-1", {
      category: "inventory",
      unreadOnly: true,
      limit: 10,
      cursor: "cursor-1",
    });
    expect(listed.unreadCount).toBe(3);
    expect(listed.nextCursor).toBe("cursor-2");
    expect(toFrontendNotification(listed.notifications[0]!).href).toBe("/inventory");

    const updated = await apiClient.notifications.updateReadState("biz-1", "notif-1", true);
    expect(updated.isRead).toBe(true);

    const allRead = await apiClient.notifications.markAllRead("biz-1", "inventory");
    expect(allRead.updatedCount).toBe(3);

    const dismissed = await apiClient.notifications.dismiss("biz-1", "notif-1");
    expect(dismissed.message).toBe("Notification dismissed");

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      "/api/backend/api/v1/businesses/biz-1/notifications?category=inventory&unreadOnly=true&limit=10&cursor=cursor-1",
      expect.any(Object)
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/backend/api/v1/businesses/biz-1/notifications/notif-1",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ isRead: true }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      "/api/backend/api/v1/businesses/biz-1/notifications/read-all",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ category: "inventory" }),
      })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      "/api/backend/api/v1/businesses/biz-1/notifications/notif-1",
      expect.objectContaining({ method: "DELETE" })
    );
  });

  it("handles notification preferences, delivery logs, outbox events, replay, and errors", async () => {
    const samplePrefs = {
      businessId: "biz-1",
      emailEnabled: true,
      smsEnabled: false,
      whatsappEnabled: true,
      paymentRemindersEnabled: true,
      stockAlertsEnabled: true,
      orderUpdatesEnabled: true,
      weeklySummaryEnabled: false,
      notificationEmail: "owner@example.com",
      whatsappPhone: "+919876543210",
      smsPhone: null,
      whatsappOptedIn: true,
      whatsappOptedInAt: "2026-11-30T09:00:00Z",
      updatedAt: "2026-11-30T09:00:00Z",
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson(samplePrefs))
      .mockResolvedValueOnce(
        okJson({
          ...samplePrefs,
          weeklySummaryEnabled: true,
        })
      )
      .mockResolvedValueOnce(
        okJson({
          deliveries: [
            {
              id: "del-1",
              businessId: "biz-1",
              outboxEventId: "evt-1",
              sourceType: "payment_reminder",
              sourceId: "rem-1",
              channel: "whatsapp",
              template: "payment_reminder",
              destinationMasked: "+91******3210",
              consentSource: "business_whatsapp_opt_in",
              status: "sent",
              provider: "whatsapp_cloud",
              providerMessageId: "wamid-123",
              attempts: 1,
              lastError: null,
              sentAt: "2026-11-30T10:00:00Z",
              createdAt: "2026-11-30T10:00:00Z",
              updatedAt: "2026-11-30T10:00:00Z",
            },
          ],
          nextCursor: null,
        })
      )
      .mockResolvedValueOnce(
        okJson({
          events: [
            {
              id: "evt-2",
              businessId: "biz-1",
              aggregateType: "invoice",
              aggregateId: "inv-1",
              eventType: "invoice.shared",
              status: "dead_letter",
              attempts: 5,
              lastError: "provider timeout",
              availableAt: "2026-11-30T10:00:00Z",
              lockedAt: null,
              processedAt: null,
              createdAt: "2026-11-30T09:30:00Z",
            },
          ],
          nextCursor: null,
        })
      )
      .mockResolvedValueOnce(
        okJson({
          id: "evt-2",
          businessId: "biz-1",
          aggregateType: "invoice",
          aggregateId: "inv-1",
          eventType: "invoice.shared",
          status: "pending",
          attempts: 0,
          lastError: null,
          availableAt: "2026-11-30T11:00:00Z",
          lockedAt: null,
          processedAt: null,
          createdAt: "2026-11-30T09:30:00Z",
        })
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "forbidden",
              message: "Owner or admin access required",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const prefs = await apiClient.notificationPreferences.get("biz-1");
    expect(prefs.whatsappOptedIn).toBe(true);

    const patched = await apiClient.notificationPreferences.update("biz-1", {
      weeklySummaryEnabled: true,
    });
    expect(patched.weeklySummaryEnabled).toBe(true);

    const deliveries = await apiClient.notificationDeliveries.list("biz-1", {
      channel: "whatsapp",
      status: "sent",
    });
    expect(deliveries.deliveries[0]?.destinationMasked).toBe("+91******3210");

    const outbox = await apiClient.outbox.list("biz-1", { status: "dead_letter" });
    expect(outbox.events[0]?.status).toBe("dead_letter");

    const replayed = await apiClient.outbox.replay("biz-1", "evt-2");
    expect(replayed.status).toBe("pending");

    await expect(apiClient.outbox.replay("biz-1", "evt-2")).rejects.toBeInstanceOf(
      ApiError
    );
  });
});
