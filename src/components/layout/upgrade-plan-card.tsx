"use client";

import { Crown, Sparkles } from "lucide-react";
import Link from "next/link";

import { useSubscriptionSummaryQuery } from "@/components/subscription/use-subscription";
import { nextUpgradePlanKey } from "@/lib/subscription-helpers";

export function UpgradePlanCard({ collapsed = false }: { collapsed?: boolean }) {
  const summaryQuery = useSubscriptionSummaryQuery();
  const nextPlan = nextUpgradePlanKey(summaryQuery.data?.effectivePlanKey);

  const label =
    nextPlan === "pro"
      ? "Upgrade to Pro"
      : nextPlan === "premium"
        ? "Upgrade to Premium"
        : "Premium active";

  const description =
    nextPlan === "pro"
      ? "Unlock unlimited invoices and 200 AI actions."
      : nextPlan === "premium"
        ? "Unlock team management, WhatsApp & 1,000 AI actions."
        : "Review monthly AI, invoice & team usage.";

  const href = nextPlan ? "/subscription/plans" : "/subscription";

  if (collapsed) {
    return (
      <Link
        href={href}
        className="mb-2 grid min-h-11 place-items-center rounded-xl bg-primary-soft text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
        aria-label={label}
        title={label}
      >
        {nextPlan ? (
          <Sparkles className="size-5" aria-hidden="true" />
        ) : (
          <Crown className="size-5" aria-hidden="true" />
        )}
      </Link>
    );
  }

  return (
    <Link
      href={href}
      className="mb-3 block rounded-2xl border border-primary/15 bg-primary-soft p-3.5 transition-colors hover:border-primary/30"
    >
      <span className="flex items-center gap-2 text-sm font-semibold text-primary">
        {nextPlan ? (
          <Sparkles className="size-4" aria-hidden="true" />
        ) : (
          <Crown className="size-4" aria-hidden="true" />
        )}
        {label}
      </span>
      <span className="mt-1.5 block text-xs leading-5 text-muted-foreground">
        {description}
      </span>
    </Link>
  );
}
