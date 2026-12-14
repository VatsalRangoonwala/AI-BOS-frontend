"use client";

import {
  Bot,
  CalendarDays,
  Check,
  Clock,
  CreditCard,
  FileText,
  MessageCircle,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";

import { PageHeader } from "@/components/shared";
import { ApiError, type UsageMetric } from "@/lib/api-client";
import {
  formatPlanMonthlyPrice,
  formatSubscriptionStatusLabel,
  nextUpgradePlanKey,
  subscriptionPlanFeatures,
  subscriptionStatusBadgeVariant,
} from "@/lib/subscription-helpers";
import { formatDate } from "@/lib/utils";
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ErrorState,
  Progress,
  Skeleton,
} from "@/components/ui";
import { SubscriptionActions } from "./subscription-actions";
import { useSubscriptionSummaryQuery } from "./use-subscription";

function UsageCard({
  icon: Icon,
  iconClassName,
  indicatorClassName,
  title,
  subtitle,
  unitLabel,
  metric,
}: {
  icon: typeof Bot;
  iconClassName: string;
  indicatorClassName?: string;
  title: string;
  subtitle: string;
  unitLabel: string;
  metric: UsageMetric;
}) {
  const max = metric.unlimited ? Math.max(metric.consumed || 1, 100) : Math.max(metric.limit, 1);
  const value = metric.unlimited ? Math.min(metric.consumed, max) : Math.min(metric.consumed, max);
  const valueLabel = metric.unlimited
    ? `${metric.consumed} / Unlimited`
    : `${metric.consumed} / ${metric.limit}`;

  return (
    <Card>
      <CardContent className="pt-5 sm:pt-6">
        <div className="mb-5 flex items-center gap-3">
          <span className={`grid size-10 place-items-center rounded-xl ${iconClassName}`}>
            <Icon className="size-5" />
          </span>
          <div>
            <p className="font-semibold">{title}</p>
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          </div>
        </div>
        <Progress
          value={value}
          max={max}
          showValue
          label={unitLabel}
          valueLabel={valueLabel}
          indicatorClassName={indicatorClassName}
        />
      </CardContent>
    </Card>
  );
}

export function SubscriptionOverviewView() {
  const summaryQuery = useSubscriptionSummaryQuery();

  if (summaryQuery.isLoading && !summaryQuery.data) {
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Plan and usage"
          title="Subscription"
          description="Review your plan, usage limits, billing cycle and payment status."
          actions={[{ label: "Compare plans", href: "/subscription/plans", icon: Sparkles }]}
        />
        <Card className="p-6">
          <Skeleton className="h-6 w-36" />
          <Skeleton className="mt-4 h-8 w-80" />
          <Skeleton className="mt-3 h-4 w-2/3" />
          <div className="mt-6 flex gap-2">
            <Skeleton className="h-11 w-36" />
            <Skeleton className="h-11 w-36" />
          </div>
        </Card>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((idx) => (
            <Card key={idx} className="p-6">
              <Skeleton className="h-10 w-40" />
              <Skeleton className="mt-5 h-4 w-full" />
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    const err = summaryQuery.error;
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Plan and usage"
          title="Subscription"
          description="Review your plan, usage limits, billing cycle and payment status."
          actions={[{ label: "Compare plans", href: "/subscription/plans", icon: Sparkles }]}
        />
        <ErrorState
          title="Could not load subscription details"
          description={
            err instanceof ApiError
              ? err.message
              : "Please check your connection and try refreshing."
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
  const sub = summary.subscription;
  const status = sub?.status ?? "active";
  const features = subscriptionPlanFeatures(summary.plan);
  const nextUpgrade = nextUpgradePlanKey(summary.effectivePlanKey);

  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        eyebrow="Plan and usage"
        title="Subscription"
        description="Review your plan, monthly usage limits, billing cycle, and Razorpay status."
        actions={[{ label: "Compare plans", href: "/subscription/plans", icon: Sparkles }]}
      />

      {summary.pendingCheckout ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-warning/35 bg-warning-soft/55 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 size-5 shrink-0 text-warning" />
            <div className="text-sm">
              <p className="font-semibold text-foreground">
                Pending {summary.pendingCheckout.planKey} checkout ({formatSubscriptionStatusLabel(summary.pendingCheckout.status)})
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Your workspace stays on {summary.plan.name} until Razorpay confirms payment via webhook.
              </p>
            </div>
          </div>
          <Link
            href={`/subscription/checkout?plan=${encodeURIComponent(summary.pendingCheckout.planKey)}`}
            className={buttonStyles({ size: "sm" })}
          >
            Resume checkout
          </Link>
        </div>
      ) : null}

      <Card className="overflow-hidden border-primary/25">
        <div className="grid lg:grid-cols-[1fr_auto]">
          <div className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">{summary.plan.name} plan</Badge>
              <Badge variant={subscriptionStatusBadgeVariant(status)}>
                {formatSubscriptionStatusLabel(status)}
              </Badge>
              {sub?.cancelAtPeriodEnd ? (
                <Badge variant="warning">Cancels at period end</Badge>
              ) : null}
            </div>
            <h2 className="mt-4 text-2xl font-bold">{summary.plan.description}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {sub?.cancelAtPeriodEnd && sub.currentPeriodEnd
                ? `Your paid entitlement remains active until ${formatDate(sub.currentPeriodEnd)}, then automatically returns to the Free plan.`
                : summary.effectivePlanKey === "free"
                  ? "Upgrade to unlock unlimited invoicing, higher AI quotas, team collaboration, and higher WhatsApp limits."
                  : "All paid quotas and entitlements for this billing cycle are verified on your account."}
            </p>
            <div className="mt-5">
              <SubscriptionActions summary={summary} />
            </div>
          </div>

          <div className="border-t border-border bg-primary-soft/45 p-5 lg:min-w-72 lg:border-l lg:border-t-0 sm:p-6">
            <p className="text-sm text-muted-foreground">
              {summary.plan.billingInterval === "month"
                ? "Monthly billing"
                : summary.plan.billingInterval === "year"
                  ? "Yearly billing"
                  : "Free tier"}
            </p>
            <p className="mt-1 text-3xl font-bold tracking-[-0.04em]">
              {formatPlanMonthlyPrice(summary.plan.priceMinor)}
              {summary.plan.priceMinor > 0 ? (
                <span className="text-base font-normal text-muted-foreground"> / mo</span>
              ) : null}
            </p>
            <p className="mt-4 flex items-center gap-2 text-sm">
              <CalendarDays className="size-4 text-primary" />
              {sub?.currentPeriodEnd
                ? `${sub.cancelAtPeriodEnd ? "Ends" : "Renews"} ${formatDate(sub.currentPeriodEnd)}`
                : "No scheduled renewal"}
            </p>
            <p className="mt-2 flex items-center gap-2 text-sm">
              <CreditCard className="size-4 text-primary" />
              {sub?.provider === "razorpay"
                ? `Razorpay (${sub.paidCount}/${sub.totalCount || "—"} cycles paid)`
                : "No payment method required"}
            </p>
          </div>
        </div>
      </Card>

      <section>
        <div className="mb-4">
          <h2 className="text-lg font-semibold">Usage for {summary.usage.periodKey}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Monthly counters reset automatically on the 1st of each UTC month.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <UsageCard
            icon={Bot}
            iconClassName="bg-primary-soft text-primary"
            title="AI actions"
            subtitle="Assistant & report quota"
            unitLabel="Used"
            metric={summary.usage.aiActions}
          />
          <UsageCard
            icon={FileText}
            iconClassName="bg-success-soft text-success"
            indicatorClassName="bg-success"
            title="Invoices issued"
            subtitle={
              summary.usage.invoicesIssued.unlimited
                ? `Unlimited on ${summary.plan.name}`
                : "Monthly issued invoice cap"
            }
            unitLabel="Issued"
            metric={summary.usage.invoicesIssued}
          />
          <UsageCard
            icon={Users}
            iconClassName="bg-info-soft text-info"
            indicatorClassName="bg-info"
            title="Team members"
            subtitle="Active + pending invites"
            unitLabel="Seats used"
            metric={summary.usage.teamMembers}
          />
          <UsageCard
            icon={MessageCircle}
            iconClassName="bg-secondary-soft text-secondary"
            indicatorClassName="bg-secondary"
            title="WhatsApp messages"
            subtitle="Monthly reminder delivery cap"
            unitLabel="Sent"
            metric={summary.usage.whatsappMessages}
          />
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Included with {summary.plan.name}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <div key={feature} className="flex items-center gap-2 text-sm">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                  <Check className="size-3" />
                </span>
                {feature}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Billing history and upgrades</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-muted-foreground">
              Inspect recorded subscription cycles, Razorpay references, and upgrade options in one place.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/subscription/billing" className={buttonStyles({ variant: "outline" })}>
                Billing history
              </Link>
              {nextUpgrade ? (
                <Link
                  href={`/subscription/checkout?plan=${nextUpgrade}`}
                  className={buttonStyles()}
                >
                  Upgrade to {nextUpgrade === "pro" ? "Pro" : "Premium"}
                </Link>
              ) : (
                <Link href="/subscription/plans" className={buttonStyles({ variant: "secondary" })}>
                  Compare all plans
                </Link>
              )}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
