"use client";

import { Check, Crown, Sparkles } from "lucide-react";
import Link from "next/link";

import { Badge, buttonStyles, Card, Skeleton } from "@/components/ui";
import {
  ALIGNED_DEFAULT_PLANS,
  formatPlanMonthlyPrice,
  planRank,
  subscriptionPlanFeatures,
} from "@/lib/subscription-helpers";
import { cn } from "@/lib/utils";
import { usePlansQuery, useSubscriptionSummaryQuery } from "./use-subscription";

export function PlanSelector({ compact = false }: { compact?: boolean }) {
  const plansQuery = usePlansQuery();
  const summaryQuery = useSubscriptionSummaryQuery();

  const plans = plansQuery.data?.plans?.length ? plansQuery.data.plans : ALIGNED_DEFAULT_PLANS;
  const effectivePlanKey = summaryQuery.data?.effectivePlanKey ?? "free";
  const currentRank = planRank(effectivePlanKey);

  if (summaryQuery.isLoading && !summaryQuery.data) {
    return (
      <div className={cn("grid gap-4", compact ? "lg:grid-cols-3" : "md:grid-cols-3")}>
        {[0, 1, 2].map((i) => (
          <Card key={i} className="space-y-4 p-6">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-10 w-36" />
            <div className="space-y-2 pt-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/5" />
            </div>
            <Skeleton className="h-11 w-full" />
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div>
      <p className="mb-6 text-center text-sm text-muted-foreground">
        Monthly INR billing powered by Razorpay. Change or cancel at the end of any billing cycle.
      </p>
      <div className={cn("grid gap-4", compact ? "lg:grid-cols-3" : "md:grid-cols-3")}>
        {plans.map((plan) => {
          const isCurrent = plan.planKey === effectivePlanKey;
          const isPopular = plan.planKey === "pro";
          const isDowngrade = planRank(plan.planKey) < currentRank;
          const features = subscriptionPlanFeatures(plan);

          return (
            <Card
              key={plan.id}
              className={cn(
                "relative flex flex-col p-5 sm:p-6",
                isPopular && "border-primary shadow-lg shadow-primary/8"
              )}
            >
              {isPopular ? (
                <Badge variant="primary" className="absolute -top-3 left-5">
                  <Sparkles className="size-3" />
                  Most popular
                </Badge>
              ) : null}

              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold">{plan.name}</h3>
                {plan.planKey === "premium" ? (
                  <Crown className="size-5 text-warning" />
                ) : null}
              </div>
              <p className="mt-2 min-h-10 text-sm text-muted-foreground">{plan.description}</p>

              <div className="mt-5">
                <span className="text-3xl font-bold tracking-[-0.04em] tabular-nums">
                  {formatPlanMonthlyPrice(plan.priceMinor)}
                </span>
                {plan.priceMinor > 0 ? (
                  <span className="text-sm text-muted-foreground"> / month</span>
                ) : null}
                <p className="mt-1 min-h-5 text-xs text-muted-foreground">
                  {plan.priceMinor > 0 ? "Billed monthly via Razorpay" : "Free forever"}
                </p>
              </div>

              <ul className="my-6 flex-1 space-y-3">
                {features.map((feature) => (
                  <li key={feature} className="flex gap-2 text-sm">
                    <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                      <Check className="size-3" />
                    </span>
                    {feature}
                  </li>
                ))}
              </ul>

              {isCurrent ? (
                <span className="flex min-h-11 items-center justify-center rounded-md border border-border bg-muted text-sm font-semibold text-muted-foreground">
                  Current plan
                </span>
              ) : isDowngrade ? (
                <Link
                  href="/subscription"
                  className={buttonStyles({ variant: "outline", block: true })}
                >
                  Downgrade via cancellation
                </Link>
              ) : (
                <Link
                  href={`/subscription/checkout?plan=${encodeURIComponent(plan.planKey)}`}
                  className={buttonStyles({
                    variant: plan.planKey === "premium" ? "secondary" : "primary",
                    block: true,
                  })}
                >
                  Choose {plan.name}
                </Link>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
