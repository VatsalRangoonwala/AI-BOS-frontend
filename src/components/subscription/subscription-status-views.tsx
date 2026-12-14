"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import Link from "next/link";

import { formatSubscriptionStatusLabel } from "@/lib/subscription-helpers";
import { Button, buttonStyles, Card } from "@/components/ui";
import { useSubscriptionSummaryQuery } from "./use-subscription";

export function SubscriptionSuccessView({
  expectedPlanKey,
}: {
  expectedPlanKey?: string;
}) {
  const targetPlan = expectedPlanKey === "pro" || expectedPlanKey === "premium" ? expectedPlanKey : undefined;

  const summaryQuery = useSubscriptionSummaryQuery({
    refetchInterval: (data) => {
      if (!data) return 2500;
      const isConfirmed =
        data.subscription?.status === "active" &&
        (targetPlan ? data.effectivePlanKey === targetPlan : data.effectivePlanKey !== "free");
      return isConfirmed ? false : 2500;
    },
  });

  const summary = summaryQuery.data;
  const isConfirmed = Boolean(
    summary &&
      summary.subscription?.status === "active" &&
      (targetPlan ? summary.effectivePlanKey === targetPlan : summary.effectivePlanKey !== "free")
  );

  const planName = summary?.plan.name ?? (targetPlan === "pro" ? "Pro" : targetPlan === "premium" ? "Premium" : "your plan");

  return (
    <div className="mx-auto flex min-h-[65dvh] max-w-2xl items-center justify-center">
      <Card className="w-full p-6 text-center sm:p-10">
        {isConfirmed ? (
          <>
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-success-soft text-success">
              <CheckCircle2 className="size-8" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.15em] text-success">
              Subscription active
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em]">
              Welcome to {planName}
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
              Your Razorpay subscription has been verified by our server and your new workspace limits are now live.
            </p>
            <div className="mt-6 rounded-xl bg-primary-soft p-4 text-left">
              <p className="flex items-center gap-2 font-semibold">
                <Sparkles className="size-4 text-primary" />
                What to explore next
              </p>
              <p className="mt-2 text-sm text-muted-foreground">
                Invite team members, run AI insights, or continue billing without monthly invoice caps.
              </p>
            </div>
          </>
        ) : (
          <>
            <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-warning-soft text-warning">
              <Clock className="size-8" />
            </span>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.15em] text-warning">
              Awaiting confirmation
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em]">
              Verifying payment status
            </h1>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
              Paid access activates automatically as soon as Razorpay delivers the verified webhook to our server.
              {summary?.pendingCheckout
                ? ` Current checkout status: ${formatSubscriptionStatusLabel(summary.pendingCheckout.status)}.`
                : summary
                  ? ` Current active plan: ${summary.plan.name}.`
                  : ""}
            </p>
            <div className="mt-5 flex justify-center">
              <Button
                variant="outline"
                onClick={() => void summaryQuery.refetch()}
                disabled={summaryQuery.isFetching}
              >
                <RefreshCw
                  className={`size-4 ${summaryQuery.isFetching ? "animate-spin" : ""}`}
                />
                Refresh status
              </Button>
            </div>
          </>
        )}

        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Link href="/subscription" className={buttonStyles()}>
            Subscription overview
            <ArrowRight className="size-4" />
          </Link>
          <Link href="/dashboard" className={buttonStyles({ variant: "outline" })}>
            Go to dashboard
          </Link>
        </div>
      </Card>
    </div>
  );
}

export function SubscriptionFailedView({
  planParam,
  reason,
}: {
  planParam?: string;
  reason?: string;
}) {
  const retryPlan = planParam === "pro" || planParam === "premium" ? planParam : "pro";
  const summaryQuery = useSubscriptionSummaryQuery();
  const currentPlanName = summaryQuery.data?.plan.name ?? "current";

  return (
    <div className="mx-auto flex min-h-[65dvh] max-w-2xl items-center justify-center">
      <Card className="w-full p-6 text-center sm:p-10">
        <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-danger-soft text-danger">
          <AlertCircle className="size-8" />
        </span>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.15em] text-danger">
          {reason === "dismissed" ? "Checkout closed" : "Payment not completed"}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-[-0.04em]">
          Your upgrade was not completed
        </h1>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-muted-foreground">
          No paid subscription has been activated. Your {currentPlanName} plan and business data remain unchanged.
        </p>
        <div className="mt-7 flex flex-col justify-center gap-2 sm:flex-row">
          <Link
            href={`/subscription/checkout?plan=${encodeURIComponent(retryPlan)}`}
            className={buttonStyles()}
          >
            <RefreshCw className="size-4" />
            Try again
          </Link>
          <Link href="/support" className={buttonStyles({ variant: "outline" })}>
            Contact support
          </Link>
        </div>
      </Card>
    </div>
  );
}
