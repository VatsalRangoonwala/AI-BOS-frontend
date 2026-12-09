import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/providers/toast-provider";
import {
  apiClient,
  type AssistantUsage,
  type BackendAIConversation,
  type BackendAIMessage,
  type DashboardSummaryData,
} from "@/lib/api-client";
import { useAIAssistantStore } from "@/lib/stores/ai-assistant-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { AIWorkspace } from "./ai-workspace";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/ai-assistant",
}));

function renderWorkspace(ui: ReactNode, queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    ),
  };
}

const bizId = "biz-phase4b-1";

const baseUsage: AssistantUsage = {
  businessId: bizId,
  periodKey: "2026-12",
  periodStart: "2026-12-01T00:00:00Z",
  periodEnd: "2027-01-01T00:00:00Z",
  planKey: "growth",
  actionLimit: 500,
  actionsUsed: 5,
  remainingActions: 495,
  callsCount: 5,
  inputTokens: 900,
  outputTokens: 320,
  estimatedCostMicros: 1100,
  toolCallsCount: 2,
  errorsCount: 0,
  lastErrorAt: null,
};

const baseSummary: DashboardSummaryData = {
  businessId: bizId,
  currency: "INR",
  timezone: "Asia/Kolkata",
  period: {
    from: "2026-12-01T00:00:00Z",
    to: "2026-12-31T23:59:59Z",
    previousFrom: "2026-11-01T00:00:00Z",
    previousTo: "2026-11-30T23:59:59Z",
    days: 31,
  },
  todaySalesMinor: 250000,
  yesterdaySalesMinor: 100000,
  todaySalesGrowthPercent: 150,
  grossSalesMinor: 1850000,
  previousGrossSalesMinor: 1400000,
  salesGrowthPercent: 32.1,
  collectedMinor: 1450000,
  previousCollectedMinor: 1100000,
  collectedGrowthPercent: 31.8,
  outstandingMinor: 400000,
  overdueMinor: 120000,
  overdueInvoiceCount: 2,
  totalOrders: 14,
  pendingOrders: 3,
  completedOrders: 11,
  totalInvoices: 12,
  averageOrderValueMinor: 132142,
  totalCustomers: 28,
  newCustomers: 4,
  returningCustomers: 12,
  inventoryCostValueMinor: 500000,
  inventoryRetailValueMinor: 820000,
  lowStockCount: 3,
  outOfStockCount: 1,
  stockAlertCount: 4,
  revenueTrend: [],
  topProducts: [],
  topCustomers: [],
  paymentMethodTotals: [],
  recentOrders: [],
  lowStockProducts: [],
  outstandingInvoices: [],
  insights: [],
};

const basePreviewCard = {
  type: "payment" as const,
  title: "Send Payment Reminder",
  summary: "Send WhatsApp reminder to Aarav Enterprises for ₹1,200",
  relatedEntityId: "inv-1",
  fields: [
    { label: "Customer", value: "Aarav Enterprises" },
    { label: "Amount Due", value: "₹1,200" },
  ],
};

describe("AIWorkspace production integration", () => {
  beforeEach(() => {
    useAIAssistantStore.getState().resetAssistant();
    useAuthStore.setState({
      user: {
        id: "usr-1",
        email: "owner@example.com",
        fullName: "Aarav Owner",
        status: "active",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
      },
      memberships: [
        {
          businessId: bizId,
          businessName: "Kiran General Store",
          role: "owner",
          status: "active",
        },
      ],
      activeBusinessId: bizId,
      activeBusiness: {
        businessId: bizId,
        businessName: "Kiran General Store",
        role: "owner",
        status: "active",
      },
      isAuthenticated: true,
      isInitialized: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("streams a new prompt, confirms the pending action with Idempotency-Key, and invalidates domain caches", async () => {
    const emptyConv: BackendAIConversation = {
      id: "conv-new-1",
      businessId: bizId,
      userId: "usr-1",
      title: "Send reminder",
      model: "gemini-2.5-flash",
      lastMessageAt: null,
      createdAt: "2026-12-09T10:00:00Z",
      updatedAt: "2026-12-09T10:00:00Z",
      archivedAt: null,
      messages: [],
      confirmations: [],
      usage: baseUsage,
    };

    const completedMsg: BackendAIMessage = {
      id: "msg-a-1",
      conversationId: "conv-new-1",
      role: "assistant",
      content: "Prepared payment reminder for Aarav Enterprises. Confirm below to send.",
      status: "confirmation_required",
      timestamp: "2026-12-09T10:00:03Z",
      model: "gemini-2.5-flash",
      providerRequestId: "gem-1",
      inputTokens: 100,
      outputTokens: 40,
      estimatedCostMicros: 150,
      latencyMs: 320,
      toolCount: 1,
      actions: [
        {
          id: "act-btn-1",
          label: "Confirm",
          type: "confirm",
          requiresConfirmation: true,
          actionId: "conf-1",
          status: "pending",
          expiresAt: "2026-12-09T18:00:00Z",
        },
      ],
      resultCard: basePreviewCard,
      toolCalls: [
        {
          id: "tc-1",
          toolName: "send_payment_reminder",
          mode: "write",
          authorizationStatus: "allowed",
          confirmationStatus: "pending",
          executionStatus: "previewed",
          durationMs: 25,
          errorCode: null,
          createdAt: "2026-12-09T10:00:02Z",
        },
      ],
      feedback: null,
      errorCode: null,
      errorMessage: null,
    };

    const pendingConf = {
      id: "conf-1",
      conversationId: "conv-new-1",
      messageId: "msg-a-1",
      toolName: "send_payment_reminder",
      entityType: "invoice",
      entityId: "inv-1",
      expectedVersion: 1,
      summary: "Send WhatsApp reminder to Aarav Enterprises",
      previewCard: basePreviewCard,
      status: "pending" as const,
      expiresAt: "2099-12-09T18:00:00Z",
      confirmedAt: null,
      cancelledAt: null,
      resultEntityType: null,
      resultEntityId: null,
      resultCard: null,
      failureReason: null,
      createdAt: "2026-12-09T10:00:02Z",
      updatedAt: "2026-12-09T10:00:02Z",
    };

    let createdYet = false;
    let confirmedYet = false;
    vi.spyOn(apiClient.assistant, "listConversations").mockImplementation(async () => ({
      conversations: createdYet ? [emptyConv] : [],
      nextCursor: null,
    }));
    vi.spyOn(apiClient.assistant, "getUsage").mockResolvedValue(baseUsage);
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(baseSummary);
    vi.spyOn(apiClient.assistant, "createConversation").mockImplementation(async () => {
      createdYet = true;
      return emptyConv;
    });
    vi.spyOn(apiClient.assistant, "getConversation").mockImplementation(async () => ({
      ...emptyConv,
      messages: [
        {
          id: "msg-u-1",
          conversationId: "conv-new-1",
          role: "user",
          content: "Send reminder to Aarav",
          status: "success",
          timestamp: "2026-12-09T10:00:01Z",
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostMicros: 0,
          latencyMs: 0,
          toolCount: 0,
          actions: [],
          resultCard: null,
          toolCalls: [],
          feedback: null,
        },
        confirmedYet ? { ...completedMsg, status: "success" } : completedMsg,
      ],
      confirmations: [
        confirmedYet
          ? {
              ...pendingConf,
              status: "confirmed",
              confirmedAt: "2026-12-09T10:01:00Z",
              resultEntityType: "payment_reminder",
              resultEntityId: "rem-99",
              resultCard: {
                ...basePreviewCard,
                title: "Reminder Sent",
                relatedEntityId: "rem-99",
              },
            }
          : pendingConf,
      ],
    }));

    vi.spyOn(apiClient.assistant, "streamMessage").mockImplementation(
      async (_bizId, _convId, input) => {
        input.onEvent({
          type: "message.started",
          data: { userMessageId: "msg-u-1", messageId: "msg-a-1", model: "gemini-2.5-flash" },
        });
        input.onEvent({
          type: "tool.started",
          data: { toolCallId: "tc-1", toolName: "send_payment_reminder", mode: "write" },
        });
        input.onEvent({
          type: "confirmation.required",
          data: {
            actionId: "conf-1",
            toolName: "send_payment_reminder",
            summary: pendingConf.summary,
            resultCard: basePreviewCard,
            actions: completedMsg.actions,
            expiresAt: pendingConf.expiresAt,
          },
        });
        input.onEvent({
          type: "text.delta",
          data: { delta: "Prepared payment reminder for Aarav Enterprises. " },
        });
        input.onEvent({
          type: "message.completed",
          data: {
            message: completedMsg,
            usage: { ...baseUsage, actionsUsed: 6, remainingActions: 494 },
          },
        });
        return { terminalEvent: "message.completed" };
      }
    );

    const confirmSpy = vi
      .spyOn(apiClient.assistant, "confirmAction")
      .mockImplementation(async () => {
        confirmedYet = true;
        return {
          action: {
            ...pendingConf,
            status: "confirmed",
            confirmedAt: "2026-12-09T10:01:00Z",
            resultEntityType: "payment_reminder",
            resultEntityId: "rem-99",
            resultCard: {
              ...basePreviewCard,
              title: "Reminder Sent",
              relatedEntityId: "rem-99",
            },
          },
          resultCard: {
            ...basePreviewCard,
            title: "Reminder Sent",
            relatedEntityId: "rem-99",
          },
          entityType: "payment_reminder",
          entityId: "rem-99",
        };
      });

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");

    renderWorkspace(<AIWorkspace />, queryClient);

    await waitFor(() => {
      expect(screen.getByText("Kiran General Store")).toBeTruthy();
      expect(screen.getByText("495 left")).toBeTruthy();
    });

    const textarea = screen.getByLabelText("Message AI Business Assistant");
    fireEvent.change(textarea, { target: { value: "Send reminder to Aarav" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(
        screen.getByText("Prepared payment reminder for Aarav Enterprises. Confirm below to send.")
      ).toBeTruthy();
    });

    const confirmBtn = await screen.findByRole("button", { name: /Confirm & Execute/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(confirmSpy).toHaveBeenCalledTimes(1);
    });
    expect(confirmSpy.mock.calls[0]?.[1]).toBe("conf-1");
    expect(confirmSpy.mock.calls[0]?.[2]?.idempotencyKey).toBeTruthy();

    await waitFor(() => {
      const link = screen.getByRole("link", { name: /View payment reminders/i });
      expect(link.getAttribute("href")).toBe("/payment-reminders");
    });

    const invalidatedKeys = invalidateSpy.mock.calls.map((c) => c[0]?.queryKey);
    expect(invalidatedKeys).toContainEqual(["payment-reminders", bizId]);
    expect(invalidatedKeys).toContainEqual(["dashboard", bizId]);
  });

  it("handles cancel, edit, feedback update, and quota exhaustion cleanly", async () => {
    const conv: BackendAIConversation = {
      id: "conv-existing-1",
      businessId: bizId,
      userId: "usr-1",
      title: "Stock update",
      model: "gemini-2.5-flash",
      lastMessageAt: "2026-12-09T09:00:00Z",
      createdAt: "2026-12-09T09:00:00Z",
      updatedAt: "2026-12-09T09:00:00Z",
      archivedAt: null,
      messages: [
        {
          id: "msg-u-1",
          conversationId: "conv-existing-1",
          role: "user",
          content: "Adjust Rice 25kg stock by +5",
          status: "success",
          timestamp: "2026-12-09T09:00:00Z",
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostMicros: 0,
          latencyMs: 0,
          toolCount: 0,
          actions: [],
          resultCard: null,
          toolCalls: [],
          feedback: null,
        },
        {
          id: "msg-a-1",
          conversationId: "conv-existing-1",
          role: "assistant",
          content: "Ready to increase Rice 25kg stock by 5 units.",
          status: "confirmation_required",
          timestamp: "2026-12-09T09:00:01Z",
          model: "gemini-2.5-flash",
          providerRequestId: "gem-2",
          inputTokens: 90,
          outputTokens: 30,
          estimatedCostMicros: 120,
          latencyMs: 250,
          toolCount: 1,
          actions: [
            {
              id: "act-c",
              label: "Confirm",
              type: "confirm",
              requiresConfirmation: true,
              actionId: "conf-stock-1",
              status: "pending",
              expiresAt: "2099-12-09T18:00:00Z",
            },
          ],
          resultCard: {
            type: "inventory",
            title: "Adjust Stock Level",
            summary: "Add 5 units to Rice 25kg",
            relatedEntityId: "prod-1",
            fields: [{ label: "Delta", value: "+5" }],
          },
          toolCalls: [],
          feedback: null,
        },
      ],
      confirmations: [
        {
          id: "conf-stock-1",
          conversationId: "conv-existing-1",
          messageId: "msg-a-1",
          toolName: "adjust_stock_level",
          entityType: "product",
          entityId: "prod-1",
          expectedVersion: 1,
          summary: "Add 5 units to Rice 25kg",
          previewCard: {
            type: "inventory",
            title: "Adjust Stock Level",
            summary: "Add 5 units to Rice 25kg",
            relatedEntityId: "prod-1",
            fields: [{ label: "Delta", value: "+5" }],
          },
          status: "pending",
          expiresAt: "2099-12-09T18:00:00Z",
          confirmedAt: null,
          cancelledAt: null,
          resultEntityType: null,
          resultEntityId: null,
          resultCard: null,
          failureReason: null,
          createdAt: "2026-12-09T09:00:01Z",
          updatedAt: "2026-12-09T09:00:01Z",
        },
      ],
      usage: { ...baseUsage, actionsUsed: 500, remainingActions: 0 },
    };

    vi.spyOn(apiClient.assistant, "listConversations").mockResolvedValue({
      conversations: [conv],
      nextCursor: null,
    });
    vi.spyOn(apiClient.assistant, "getConversation").mockResolvedValue(conv);
    vi.spyOn(apiClient.assistant, "getUsage").mockResolvedValue({
      ...baseUsage,
      actionsUsed: 500,
      remainingActions: 0,
    });
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(baseSummary);

    const feedbackSpy = vi
      .spyOn(apiClient.assistant, "updateMessageFeedback")
      .mockResolvedValueOnce({
        ...conv.messages[1]!,
        feedback: "up",
      });

    const cancelSpy = vi
      .spyOn(apiClient.assistant, "cancelAction")
      .mockResolvedValueOnce({
        action: {
          ...conv.confirmations[0]!,
          status: "cancelled",
          cancelledAt: "2026-12-09T09:01:00Z",
        },
        resultCard: null,
        entityType: null,
        entityId: null,
      });

    renderWorkspace(<AIWorkspace />);

    await waitFor(() => {
      expect(screen.getByText(/Monthly AI limit reached/i)).toBeTruthy();
    });

    const composer = screen.getByLabelText("Message AI Business Assistant") as HTMLTextAreaElement;
    expect(composer.disabled).toBe(true);

    const upButton = await screen.findByRole("button", { name: "Helpful" });
    fireEvent.click(upButton);
    await waitFor(() => {
      expect(feedbackSpy).toHaveBeenCalledWith(bizId, "conv-existing-1", "msg-a-1", "up");
    });

    const editButton = screen.getByRole("button", { name: /Edit request/i });
    fireEvent.click(editButton);

    await waitFor(() => {
      expect(cancelSpy).toHaveBeenCalledWith(bizId, "conf-stock-1");
      expect(composer.value).toBe("Adjust Rice 25kg stock by +5");
    });
  });

  it("renders SSE error with retry action when provider returns retryable failure", async () => {
    const emptyConv: BackendAIConversation = {
      id: "conv-err-1",
      businessId: bizId,
      userId: "usr-1",
      title: "Sales query",
      model: "gemini-2.5-flash",
      lastMessageAt: null,
      createdAt: "2026-12-09T11:00:00Z",
      updatedAt: "2026-12-09T11:00:00Z",
      archivedAt: null,
      messages: [],
      confirmations: [],
      usage: baseUsage,
    };

    vi.spyOn(apiClient.assistant, "listConversations").mockResolvedValue({
      conversations: [emptyConv],
      nextCursor: null,
    });
    vi.spyOn(apiClient.assistant, "getConversation").mockResolvedValue(emptyConv);
    vi.spyOn(apiClient.assistant, "getUsage").mockResolvedValue(baseUsage);
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(baseSummary);

    let attempt = 0;
    const streamSpy = vi
      .spyOn(apiClient.assistant, "streamMessage")
      .mockImplementation(async (_biz, _conv, input) => {
        attempt += 1;
        if (attempt === 1) {
          input.onEvent({
            type: "error",
            data: {
              code: "assistant_provider_unavailable",
              message: "Upstream timeout, retry shortly.",
              retryable: true,
            },
          });
          return { terminalEvent: "error" };
        }
        input.onEvent({
          type: "message.completed",
          data: {
            message: {
              id: "msg-ok-2",
              conversationId: "conv-err-1",
              role: "assistant",
              content: "Recovered sales total is ₹18,500.",
              status: "success",
              timestamp: "2026-12-09T11:00:05Z",
              inputTokens: 50,
              outputTokens: 20,
              estimatedCostMicros: 80,
              latencyMs: 180,
              toolCount: 0,
              actions: [],
              resultCard: null,
              toolCalls: [],
              feedback: null,
            },
          },
        });
        return { terminalEvent: "message.completed" };
      });

    renderWorkspace(<AIWorkspace />);

    await waitFor(() => {
      expect(screen.getByLabelText("Message AI Business Assistant")).toBeTruthy();
    });

    const textarea = screen.getByLabelText("Message AI Business Assistant");
    fireEvent.change(textarea, { target: { value: "Summarize monthly sales" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    const retryBtn = await screen.findByRole("button", { name: "Retry" });
    expect(screen.getByText("Upstream timeout, retry shortly.")).toBeTruthy();

    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(streamSpy).toHaveBeenCalledTimes(2);
      expect(screen.getByText("Recovered sales total is ₹18,500.")).toBeTruthy();
    });
  });

  it("renders assistant GFM markdown (headings, bold, lists, tables, code) safely without XSS", async () => {
    const mdConv: BackendAIConversation = {
      id: "conv-md-1",
      businessId: bizId,
      userId: "usr-1",
      title: "Low stock breakdown",
      model: "gemini-3.5-flash-lite",
      lastMessageAt: "2026-12-09T12:00:00Z",
      createdAt: "2026-12-09T12:00:00Z",
      updatedAt: "2026-12-09T12:00:00Z",
      archivedAt: null,
      messages: [
        {
          id: "msg-md-u",
          conversationId: "conv-md-1",
          role: "user",
          content: "Show low stock report",
          status: "success",
          timestamp: "2026-12-09T12:00:00Z",
          inputTokens: 0,
          outputTokens: 0,
          estimatedCostMicros: 0,
          latencyMs: 0,
          toolCount: 0,
          actions: [],
          resultCard: null,
          toolCalls: [],
          feedback: null,
        },
        {
          id: "msg-md-a",
          conversationId: "conv-md-1",
          role: "assistant",
          content: [
            "## Low Stock Report",
            "",
            "- **Rice 25kg** (`SMK-101`): 4 bags left",
            "",
            "| SKU | Qty |",
            "| --- | --- |",
            "| SMK-101 | 4 |",
            "",
            "View [Inventory](/inventory) or [Unsafe](javascript:alert(1)).",
            "",
            "<script>window.__xss=1</script>",
          ].join("\n"),
          status: "success",
          timestamp: "2026-12-09T12:00:02Z",
          inputTokens: 80,
          outputTokens: 60,
          estimatedCostMicros: 110,
          latencyMs: 210,
          toolCount: 1,
          actions: [],
          resultCard: null,
          toolCalls: [],
          feedback: null,
        },
      ],
      confirmations: [],
      usage: baseUsage,
    };

    vi.spyOn(apiClient.assistant, "listConversations").mockResolvedValue({
      conversations: [mdConv],
      nextCursor: null,
    });
    vi.spyOn(apiClient.assistant, "getConversation").mockResolvedValue(mdConv);
    vi.spyOn(apiClient.assistant, "getUsage").mockResolvedValue(baseUsage);
    vi.spyOn(apiClient.dashboard, "summary").mockResolvedValue(baseSummary);

    renderWorkspace(<AIWorkspace />);

    const heading = await screen.findByRole("heading", { level: 2, name: "Low Stock Report" });
    expect(heading).toBeTruthy();

    const boldItem = screen.getByText("Rice 25kg");
    expect(boldItem.tagName.toLowerCase()).toBe("strong");

    const codeCell = screen.getByText("SMK-101", { selector: "code" });
    expect(codeCell).toBeTruthy();

    const table = screen.getByRole("table");
    expect(table.textContent).toContain("Qty");

    const inventoryLink = screen.getByRole("link", { name: "Inventory" });
    expect(inventoryLink.getAttribute("href")).toBe("/inventory");

    expect(screen.queryByRole("link", { name: "Unsafe" })).toBeNull();
    expect(document.querySelector("script")).toBeNull();
  });
});
