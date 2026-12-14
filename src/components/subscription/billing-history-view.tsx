"use client";

import { ReceiptIndianRupee, RefreshCw } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs, DataExplorer, PageHeader, type DataRow } from "@/components/shared";
import { ApiError, paiseToRupees } from "@/lib/api-client";
import { formatSubscriptionStatusLabel } from "@/lib/subscription-helpers";
import { formatDate, formatINR } from "@/lib/utils";
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  ErrorState,
  Skeleton,
} from "@/components/ui";
import { useSubscriptionSummaryQuery } from "./use-subscription";

export function BillingHistoryView() {
  const summaryQuery = useSubscriptionSummaryQuery();

  if (summaryQuery.isLoading && !summaryQuery.data) {
    return (
      <div className="app-page-enter space-y-6">
        <Breadcrumbs
          items={[
            { label: "Subscription", href: "/subscription" },
            { label: "Billing" },
          ]}
        />
        <PageHeader
          eyebrow="Subscription ledger"
          title="Billing history"
          description="Review recorded subscription checkouts, cycles, and statuses."
        />
        <div className="grid gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <Card key={idx} className="p-6">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-8 w-32" />
            </Card>
          ))}
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    const err = summaryQuery.error;
    return (
      <div className="app-page-enter space-y-6">
        <Breadcrumbs
          items={[
            { label: "Subscription", href: "/subscription" },
            { label: "Billing" },
          ]}
        />
        <ErrorState
          title="Could not load billing history"
          description={
            err instanceof ApiError
              ? err.message
              : "Please check your connection and retry."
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
  const rows: DataRow[] = summary.history.map((item) => ({
    id: item.id,
    reference: item.providerSubscriptionId || item.id.slice(0, 8),
    date: item.createdAt,
    plan: item.planName,
    amount: paiseToRupees(item.priceMinor),
    cycles: `${item.paidCount} / ${item.totalCount || "—"}`,
    status: item.status,
  }));

  const totalPaidCyclesAmount = summary.history.reduce(
    (sum, item) => sum + paiseToRupees(item.priceMinor) * Math.max(item.paidCount, 0),
    0
  );

  return (
    <div className="app-page-enter space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Breadcrumbs
            items={[
              { label: "Subscription", href: "/subscription" },
              { label: "Billing" },
            ]}
          />
          <PageHeader
            eyebrow="Subscription ledger"
            title="Billing history"
            description="Review recorded subscription plans, cycles, and payment confirmations from your business database."
          />
        </div>
        <Link href="/subscription/plans" className={buttonStyles({ variant: "outline" })}>
          Compare plans
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">Recorded paid volume</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{formatINR(totalPaidCyclesAmount)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">
              {summary.subscription?.cancelAtPeriodEnd ? "Current period ends" : "Next renewal"}
            </p>
            <p className="mt-2 text-2xl font-bold">
              {summary.subscription?.currentPeriodEnd
                ? formatDate(summary.subscription.currentPeriodEnd)
                : "No renewal scheduled"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-sm text-muted-foreground">Current plan status</p>
            <div className="mt-2 flex items-center gap-2">
              <Badge variant="primary">{summary.plan.name}</Badge>
              <span className="text-sm font-medium text-muted-foreground">
                {formatSubscriptionStatusLabel(summary.subscription?.status ?? "active")}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      <section id="billing-history">
        <DataExplorer
          rows={rows}
          columns={[
            { key: "reference", label: "Subscription ID", priority: "primary" },
            { key: "date", label: "Created", format: "date" },
            { key: "plan", label: "Plan" },
            { key: "amount", label: "Monthly price", format: "currency", align: "right" },
            { key: "cycles", label: "Paid cycles" },
            { key: "status", label: "Status", format: "status" },
          ]}
          searchKeys={["reference", "plan", "status"]}
          searchPlaceholder="Search subscription records…"
          emptyTitle="No subscription records yet"
          emptyDescription="Subscription checkouts and plan activations for this business will appear here."
        />
      </section>

      <div className="flex gap-3 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <ReceiptIndianRupee className="size-5 shrink-0 text-primary" />
        Billing statuses update automatically after Razorpay webhooks and worker reconciliation verify each payment event.
      </div>
    </div>
  );
}
