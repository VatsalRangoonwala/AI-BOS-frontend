import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiClient } from "./api-client";
import {
  ALIGNED_DEFAULT_PLANS,
  formatPlanLimitMessage,
  isPlanLimitError,
  nextUpgradePlanKey,
  subscriptionPlanFeatures,
} from "./subscription-helpers";

function okJson(data: unknown, status = 200) {
  return new Response(JSON.stringify({ data }), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("apiClient plans & subscriptions integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads public plans and business subscription summary with billing history", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(okJson({ plans: ALIGNED_DEFAULT_PLANS }))
      .mockResolvedValueOnce(
        okJson({
          effectivePlanKey: "pro",
          subscription: {
            id: "sub-1",
            businessId: "biz-1",
            planId: "plan-pro",
            planKey: "pro",
            provider: "razorpay",
            providerSubscriptionId: "sub_rzp_123",
            status: "active",
            totalCount: 12,
            paidCount: 1,
            currentPeriodStart: "2026-12-01T00:00:00Z",
            currentPeriodEnd: "2027-01-01T00:00:00Z",
            cancelAtPeriodEnd: false,
            version: 2,
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-01T00:00:00Z",
          },
          pendingCheckout: null,
          plan: ALIGNED_DEFAULT_PLANS[1],
          entitlements: ALIGNED_DEFAULT_PLANS[1].entitlements,
          usage: {
            periodKey: "2026-12",
            invoicesIssued: { metric: "invoices_issued", consumed: 14, limit: -1, unlimited: true },
            aiActions: { metric: "ai_actions", consumed: 12, limit: 200, unlimited: false },
            whatsappMessages: { metric: "whatsapp_messages", consumed: 3, limit: 100, unlimited: false },
            teamMembers: { metric: "team_members", consumed: 2, limit: 5, unlimited: false },
          },
          history: [
            {
              id: "sub-1",
              planKey: "pro",
              planName: "Pro",
              billingInterval: "month",
              priceMinor: 49900,
              currency: "INR",
              provider: "razorpay",
              providerSubscriptionId: "sub_rzp_123",
              providerPaymentId: "pay_rzp_456",
              status: "active",
              paidCount: 1,
              totalCount: 12,
              cancelAtPeriodEnd: false,
              createdAt: "2026-12-01T00:00:00Z",
            },
          ],
        })
      );

    vi.stubGlobal("fetch", fetchMock);

    const plansRes = await apiClient.plans.list();
    expect(plansRes.plans).toHaveLength(3);
    expect(plansRes.plans[1]?.priceMinor).toBe(49900);

    const summary = await apiClient.subscriptions.get("biz-1");
    expect(summary.effectivePlanKey).toBe("pro");
    expect(summary.history).toHaveLength(1);
    expect(summary.history[0]?.providerPaymentId).toBe("pay_rzp_456");
    expect(nextUpgradePlanKey(summary.effectivePlanKey)).toBe("premium");
    expect(subscriptionPlanFeatures(summary.plan)).toContain("Unlimited issued invoices");
  });

  it("forwards Idempotency-Key and If-Match on checkout and cancel, and preserves 403 details", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        okJson(
          {
            subscription: {
              id: "sub-2",
              businessId: "biz-1",
              planId: "plan-premium",
              planKey: "premium",
              provider: "razorpay",
              providerSubscriptionId: "sub_local_abc",
              status: "created",
              totalCount: 12,
              paidCount: 0,
              cancelAtPeriodEnd: false,
              version: 1,
              createdAt: "2026-12-14T00:00:00Z",
              updatedAt: "2026-12-14T00:00:00Z",
            },
            plan: ALIGNED_DEFAULT_PLANS[2],
            checkout: {
              provider: "razorpay",
              keyId: "rzp_test_local",
              subscriptionId: "sub_local_abc",
              shortUrl: "https://rzp.io/i/sub_local_abc",
            },
          },
          201
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "plan_limit_exceeded",
              message: "Monthly invoice limit reached.",
              details: {
                planKey: "free",
                feature: "invoices_issued",
                limit: 25,
                consumed: 25,
              },
            },
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        )
      );

    vi.stubGlobal("fetch", fetchMock);

    const checkoutRes = await apiClient.subscriptions.checkout(
      "biz-1",
      { planKey: "premium", totalCount: 12 },
      { idempotencyKey: "chk-idem-1" }
    );
    expect(checkoutRes.checkout.subscriptionId).toBe("sub_local_abc");

    const [, chkInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const chkHeaders = new Headers(chkInit.headers);
    expect(chkHeaders.get("Idempotency-Key")).toBe("chk-idem-1");
    expect(chkHeaders.get("X-Business-ID")).toBe("biz-1");

    let limitErr: unknown = null;
    try {
      await apiClient.subscriptions.cancel(
        "biz-1",
        { cancelAtPeriodEnd: true },
        { version: 3, idempotencyKey: "cancel-idem-1" }
      );
    } catch (err) {
      limitErr = err;
    }

    const [, cancelInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    const cancelHeaders = new Headers(cancelInit.headers);
    expect(cancelHeaders.get("If-Match")).toBe('"3"');
    expect(cancelHeaders.get("Idempotency-Key")).toBe("cancel-idem-1");

    expect(isPlanLimitError(limitErr)).toBe(true);
    expect((limitErr as ApiError).details?.limit).toBe(25);
    expect(formatPlanLimitMessage(limitErr as ApiError)).toContain("25/25 invoices issued used");
  });
});
