import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient, type AssistantSSEEvent } from "./api-client";

const sampleUsage = {
  businessId: "biz-1",
  periodKey: "2026-12",
  periodStart: "2026-12-01T00:00:00Z",
  periodEnd: "2027-01-01T00:00:00Z",
  planKey: "growth",
  actionLimit: 500,
  actionsUsed: 12,
  remainingActions: 488,
  callsCount: 12,
  inputTokens: 1500,
  outputTokens: 600,
  estimatedCostMicros: 2500,
  toolCallsCount: 4,
  errorsCount: 0,
  lastErrorAt: null,
};

const samplePreviewCard = {
  type: "payment" as const,
  title: "Send Payment Reminder",
  summary: "Send WhatsApp reminder to Aarav Enterprises for ₹12,500",
  relatedEntityId: "inv-101",
  fields: [
    { label: "Customer", value: "Aarav Enterprises" },
    { label: "Amount Due", value: "₹12,500" },
  ],
};

const sampleConfirmation = {
  id: "act-1",
  conversationId: "conv-1",
  messageId: "msg-2",
  toolName: "send_payment_reminder",
  entityType: "invoice",
  entityId: "inv-101",
  expectedVersion: 1,
  summary: "Send reminder to Aarav Enterprises for INV-101",
  previewCard: samplePreviewCard,
  status: "pending" as const,
  expiresAt: "2026-12-09T16:00:00Z",
  confirmedAt: null,
  cancelledAt: null,
  resultEntityType: null,
  resultEntityId: null,
  resultCard: null,
  failureReason: null,
  createdAt: "2026-12-09T15:00:00Z",
  updatedAt: "2026-12-09T15:00:00Z",
};

const sampleAssistantMessage = {
  id: "msg-2",
  conversationId: "conv-1",
  role: "assistant" as const,
  content: "I prepared a payment reminder for Aarav Enterprises. Confirm below to send it.",
  status: "confirmation_required" as const,
  timestamp: "2026-12-09T15:00:02Z",
  model: "gemini-2.5-flash",
  providerRequestId: "gem-req-1",
  inputTokens: 120,
  outputTokens: 45,
  estimatedCostMicros: 200,
  latencyMs: 650,
  toolCount: 1,
  actions: [
    {
      id: "btn-confirm",
      label: "Confirm & Send",
      type: "confirm" as const,
      requiresConfirmation: true,
      actionId: "act-1",
      status: "pending",
      expiresAt: "2026-12-09T16:00:00Z",
    },
  ],
  resultCard: samplePreviewCard,
  toolCalls: [
    {
      id: "tc-1",
      toolName: "send_payment_reminder",
      mode: "write" as const,
      authorizationStatus: "allowed" as const,
      confirmationStatus: "pending" as const,
      executionStatus: "previewed" as const,
      durationMs: 42,
      errorCode: null,
      createdAt: "2026-12-09T15:00:01Z",
    },
  ],
  feedback: null,
  errorCode: null,
  errorMessage: null,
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

describe("apiClient Phase 4B assistant", () => {
  it("lists, creates, loads, archives conversations and updates message feedback + usage", async () => {
    const convSummary = {
      id: "conv-1",
      businessId: "biz-1",
      userId: "usr-1",
      title: "Overdue invoices",
      model: "gemini-2.5-flash",
      lastMessageAt: "2026-12-09T15:00:02Z",
      createdAt: "2026-12-09T15:00:00Z",
      updatedAt: "2026-12-09T15:00:02Z",
      archivedAt: null,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson({ conversations: [convSummary], nextCursor: "cur-2" }))
      .mockResolvedValueOnce(
        okJson(
          {
            ...convSummary,
            messages: [sampleAssistantMessage],
            confirmations: [sampleConfirmation],
            usage: sampleUsage,
          },
          201
        )
      )
      .mockResolvedValueOnce(
        okJson({
          ...convSummary,
          messages: [sampleAssistantMessage],
          confirmations: [sampleConfirmation],
          usage: sampleUsage,
        })
      )
      .mockResolvedValueOnce(okJson({ ...sampleAssistantMessage, feedback: "up" }))
      .mockResolvedValueOnce(okJson(sampleUsage))
      .mockResolvedValueOnce(okJson({ id: "conv-1", archivedAt: "2026-12-09T15:05:00Z" }));

    vi.stubGlobal("fetch", fetchMock);

    const listed = await apiClient.assistant.listConversations("biz-1", { q: "Overdue", limit: 20 });
    expect(listed.conversations).toHaveLength(1);
    expect(listed.nextCursor).toBe("cur-2");
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/backend/api/v1/businesses/biz-1/conversations?q=Overdue&limit=20"
    );

    const created = await apiClient.assistant.createConversation("biz-1", {
      title: "Overdue invoices",
    });
    expect(created.id).toBe("conv-1");
    expect(created.messages).toHaveLength(1);

    const loaded = await apiClient.assistant.getConversation("biz-1", "conv-1");
    expect(loaded.confirmations[0]?.id).toBe("act-1");

    const updatedFeedback = await apiClient.assistant.updateMessageFeedback(
      "biz-1",
      "conv-1",
      "msg-2",
      "up"
    );
    expect(updatedFeedback.feedback).toBe("up");

    const usage = await apiClient.assistant.getUsage("biz-1");
    expect(usage.remainingActions).toBe(488);

    const archived = await apiClient.assistant.archiveConversation("biz-1", "conv-1");
    expect(archived.archivedAt).toBe("2026-12-09T15:05:00Z");
  });

  it("confirms actions with Idempotency-Key and cancels pending actions", async () => {
    const confirmedResult = {
      action: {
        ...sampleConfirmation,
        status: "confirmed",
        confirmedAt: "2026-12-09T15:02:00Z",
        resultEntityType: "payment_reminder",
        resultEntityId: "rem-55",
        resultCard: samplePreviewCard,
      },
      resultCard: samplePreviewCard,
      entityType: "payment_reminder",
      entityId: "rem-55",
    };
    const cancelledResult = {
      action: {
        ...sampleConfirmation,
        status: "cancelled",
        cancelledAt: "2026-12-09T15:03:00Z",
      },
      resultCard: null,
      entityType: null,
      entityId: null,
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson(confirmedResult))
      .mockResolvedValueOnce(okJson(cancelledResult));

    vi.stubGlobal("fetch", fetchMock);

    const confirmed = await apiClient.assistant.confirmAction("biz-1", "act-1", {
      idempotencyKey: "confirm-act-1",
    });
    expect(confirmed.action.status).toBe("confirmed");
    expect(confirmed.entityId).toBe("rem-55");

    const confirmHeaders = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(confirmHeaders.get("Idempotency-Key")).toBe("confirm-act-1");
    expect(confirmHeaders.get("X-Business-ID")).toBe("biz-1");

    const cancelled = await apiClient.assistant.cancelAction("biz-1", "act-1");
    expect(cancelled.action.status).toBe("cancelled");
  });

  it("streams and validates split-chunk SSE events in order", async () => {
    const encoder = new TextEncoder();
    const chunks = [
      'id: 1\nevent: message.started\ndata: {"userMessageId":"msg-1","model":"gemini-2.5-flash"}\n\n',
      'id: 2\nevent: tool.started\ndata: {"toolCallId":"tc-1","toolName":"send_payment_',
      'reminder","mode":"write"}\n\nid: 3\nevent: confirmation.required\ndata: ',
      JSON.stringify({
        actionId: "act-1",
        toolName: "send_payment_reminder",
        summary: sampleConfirmation.summary,
        resultCard: samplePreviewCard,
        actions: sampleAssistantMessage.actions,
        expiresAt: sampleConfirmation.expiresAt,
      }) + "\n\n",
      'id: 4\nevent: text.delta\ndata: {"delta":"Prepared reminder for ₹"}\n\n',
      `id: 5\nevent: message.completed\ndata: ${JSON.stringify({
        message: sampleAssistantMessage,
        usage: sampleUsage,
      })}\n\n`,
    ];

    const sseBody = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(sseBody, {
          status: 200,
          headers: { "Content-Type": "text/event-stream; charset=utf-8" },
        })
      )
    );

    const events: AssistantSSEEvent[] = [];
    const result = await apiClient.assistant.streamMessage("biz-1", "conv-1", {
      content: "Send reminder to Aarav",
      businessDataEnabled: true,
      idempotencyKey: "msg-idem-1",
      onEvent: (event) => events.push(event),
    });

    expect(result.terminalEvent).toBe("message.completed");
    expect(events.map((e) => e.type)).toEqual([
      "message.started",
      "tool.started",
      "confirmation.required",
      "text.delta",
      "message.completed",
    ]);
    const completed = events[4];
    expect(completed?.type).toBe("message.completed");
    if (completed?.type === "message.completed") {
      expect(completed.data.message.id).toBe("msg-2");
      expect(completed.data.usage?.remainingActions).toBe(488);
    }
  });

  it("throws typed ApiError on 403 quota exceeded and handles stream abort", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "assistant_quota_exceeded",
              message: "Monthly AI assistant usage limit reached",
              requestId: "req-quota-1",
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        )
      )
    );

    await expect(
      apiClient.assistant.streamMessage("biz-1", "conv-1", {
        content: "Summarize sales",
        onEvent: () => undefined,
      })
    ).rejects.toMatchObject({
      status: 403,
      code: "assistant_quota_exceeded",
    });

    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValueOnce(new DOMException("Aborted", "AbortError"))
    );

    let thrown: unknown = null;
    try {
      await apiClient.assistant.streamMessage("biz-1", "conv-1", {
        content: "Cancel me",
        signal: controller.signal,
        onEvent: () => undefined,
      });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(ApiError);
    expect((thrown as ApiError).code).toBe("stream_aborted");
  });
});
