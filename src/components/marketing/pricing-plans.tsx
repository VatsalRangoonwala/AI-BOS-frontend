"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { apiClient } from "@/lib/api-client";
import {
  ALIGNED_DEFAULT_PLANS,
  formatPlanMonthlyPrice,
  subscriptionPlanFeatures,
} from "@/lib/subscription-helpers";
import { cn } from "@/lib/utils";

export function PricingPlans() {
  const plansQuery = useQuery({
    queryKey: ["plans", "public"],
    queryFn: () => apiClient.plans.list(),
    staleTime: 5 * 60_000,
    placeholderData: { plans: ALIGNED_DEFAULT_PLANS },
  });

  const plans = plansQuery.data?.plans?.length
    ? plansQuery.data.plans
    : ALIGNED_DEFAULT_PLANS;

  return (
    <div>
      <p className="text-center text-sm text-muted-foreground">
        Transparent monthly INR pricing via Razorpay. Start free and upgrade when your shop needs higher quotas.
      </p>

      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {plans.map((plan) => {
          const recommended = plan.planKey === "pro";
          const features = subscriptionPlanFeatures(plan);
          const ctaLabel =
            plan.planKey === "free" ? "Start free" : `Choose ${plan.name}`;

          return (
            <article
              className={cn(
                "relative flex rounded-2xl border bg-card p-6 shadow-card sm:p-7",
                recommended ? "border-primary ring-1 ring-primary" : "border-border"
              )}
              key={plan.id}
            >
              <div className="flex w-full flex-col">
                <div className="flex min-h-7 items-center justify-between gap-3">
                  <h2 className="text-xl font-bold tracking-tight">{plan.name}</h2>
                  {recommended ? (
                    <Badge variant="primary">
                      <Sparkles className="size-3" aria-hidden="true" />
                      Most popular
                    </Badge>
                  ) : null}
                </div>
                <p className="mt-3 min-h-12 text-sm leading-6 text-muted-foreground">
                  {plan.description}
                </p>
                <div className="mt-6">
                  <span className="text-4xl font-bold tracking-[-0.05em] tabular-nums">
                    {formatPlanMonthlyPrice(plan.priceMinor)}
                  </span>
                  {plan.priceMinor > 0 ? (
                    <span className="ml-1 text-sm text-muted-foreground">/ month</span>
                  ) : null}
                </div>
                <p className="mt-2 min-h-5 text-xs text-muted-foreground">
                  {plan.priceMinor > 0
                    ? "Billed monthly via Razorpay"
                    : "Free forever for getting started"}
                </p>
                <Link
                  href={`/register?plan=${encodeURIComponent(plan.planKey)}`}
                  className={buttonStyles({
                    variant: recommended ? "primary" : "outline",
                    size: "lg",
                    block: true,
                    className: "mt-6 rounded-xl",
                  })}
                >
                  {ctaLabel}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
                <ul className="mt-7 space-y-3 border-t border-border pt-6">
                  {features.map((feature) => (
                    <li className="flex items-start gap-3 text-sm leading-5" key={feature}>
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                        <Check className="size-3" aria-hidden="true" />
                      </span>
                      {feature}
                    </li>
                  ))}
                </ul>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
