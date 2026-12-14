"use client";

import { Check, CreditCard, LockKeyhole, RefreshCw, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs, PageHeader } from "@/components/shared";
import { ApiError } from "@/lib/api-client";
import {
  ALIGNED_DEFAULT_PLANS,
  formatPlanMonthlyPrice,
  subscriptionPlanFeatures,
} from "@/lib/subscription-helpers";
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  Skeleton,
} from "@/components/ui";
import { CheckoutAction } from "./subscription-actions";
import { usePlansQuery, useSubscriptionSummaryQuery } from "./use-subscription";

export function CheckoutView({ planParam }: { planParam?: string }) {
  const normalizedPlanKey = planParam === "pro" ? "pro" : "premium";
  const plansQuery = usePlansQuery();
  const summaryQuery = useSubscriptionSummaryQuery();

  const plans = plansQuery.data?.plans?.length ? plansQuery.data.plans : ALIGNED_DEFAULT_PLANS;
  const selectedPlan =
    plans.find((p) => p.planKey === normalizedPlanKey) ??
    ALIGNED_DEFAULT_PLANS.find((p) => p.planKey === normalizedPlanKey)!;

  if (summaryQuery.isLoading && !summaryQuery.data) {
    return (
      <div className="app-page-enter mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-14 w-64" />
        <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
          <Card className="h-72 p-6">
            <Skeleton className="h-6 w-44" />
            <Skeleton className="mt-4 h-36 w-full" />
          </Card>
          <Card className="h-72 p-6">
            <Skeleton className="h-6 w-36" />
            <Skeleton className="mt-4 h-24 w-full" />
          </Card>
        </div>
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <div className="app-page-enter mx-auto max-w-4xl space-y-6">
        <Breadcrumbs
          items={[
            { label: "Subscription", href: "/subscription" },
            { label: "Plans", href: "/subscription/plans" },
            { label: "Checkout" },
          ]}
        />
        <ErrorState
          title="Could not prepare checkout"
          description={
            summaryQuery.error instanceof ApiError
              ? summaryQuery.error.message
              : "Unable to load your business subscription state."
          }
          action={
            <Button onClick={() => void summaryQuery.refetch()}>
              <RefreshCw className="size-4" />
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const alreadyActiveOnSamePlan =
    summary?.effectivePlanKey === selectedPlan.planKey &&
    summary?.subscription?.status === "active";
  const priceDisplay = formatPlanMonthlyPrice(selectedPlan.priceMinor);
  const features = subscriptionPlanFeatures(selectedPlan);

  return (
    <div className="app-page-enter mx-auto max-w-5xl space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: "Subscription", href: "/subscription" },
            { label: "Plans", href: "/subscription/plans" },
            { label: "Checkout" },
          ]}
        />
        <PageHeader
          eyebrow="Razorpay subscription checkout"
          title={`Upgrade to ${selectedPlan.name}`}
          description="Authorize your recurring Razorpay subscription. Paid entitlements unlock automatically once the webhook confirms payment."
        />
      </div>

      {alreadyActiveOnSamePlan ? (
        <Card className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <Badge variant="success">Already active</Badge>
              <h2 className="mt-2 text-lg font-bold">
                Your business is already on the {selectedPlan.name} plan
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Return to your subscription overview to manage billing or choose a different tier.
              </p>
            </div>
            <Link href="/subscription" className={buttonStyles()}>
              Go to subscription
            </Link>
          </div>
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Included with {selectedPlan.name}</CardTitle>
              <Badge variant="info">Razorpay mandate</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {features.map((feature) => (
                <li key={feature} className="flex items-start gap-2 text-sm">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                    <Check className="size-3" />
                  </span>
                  {feature}
                </li>
              ))}
            </ul>

            <div className="rounded-xl border border-dashed border-border-strong p-5">
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
                  <CreditCard className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">UPI Autopay, Card & Netbanking via Razorpay</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    Payment details are collected directly inside Razorpay&apos;s hosted checkout modal and verified via signed webhooks before changing your workspace plan.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3 rounded-xl bg-success-soft p-4 text-sm text-success">
              <ShieldCheck className="size-5 shrink-0" />
              <p>
                <strong>Server-verified activation.</strong>
                <br />
                Your browser session never grants paid access on its own — PostgreSQL verifies every Razorpay event before activating {selectedPlan.name}.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="rounded-xl bg-primary-soft p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-primary">
                Selected plan
              </p>
              <p className="mt-1 text-xl font-bold">{selectedPlan.name}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Current plan: {summary?.plan.name ?? "Free"}
              </p>
            </div>

            <dl className="my-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">Recurring cycle</dt>
                <dd className="font-semibold">Monthly (12 max cycles)</dd>
              </div>
              <div className="flex justify-between border-t border-border pt-3 text-base">
                <dt className="font-semibold">Plan amount</dt>
                <dd className="font-bold tabular-nums">{priceDisplay} / mo</dd>
              </div>
            </dl>

            <CheckoutAction key={selectedPlan.planKey} plan={selectedPlan} />

            <p className="mt-3 flex items-center justify-center gap-1 text-center text-[0.68rem] leading-5 text-muted-foreground">
              <LockKeyhole className="size-3" />
              Idempotent checkout protected against duplicate charges
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
