"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  Clock3,
  IndianRupee,
  Package,
  Plus,
  ShoppingCart,
  Store,
  TrendingUp,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";

import {
  formatLocalDateISO,
  resolveDateBounds,
  type AnalyticsRangeId,
} from "@/components/analytics/analytics-range-provider";
import { RevenueChart } from "@/components/charts";
import {
  AIInsightActions,
  ReminderButton,
} from "@/components/dashboard/dashboard-actions";
import { PendingInvitationsPanel } from "@/components/settings/pending-invitations-panel";
import {
  AIInsightCard,
  ChartCard,
  DateRangePicker,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
  SkeletonGroup,
} from "@/components/ui";
import { ApiError, apiClient, paiseToRupees } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate, formatINR } from "@/lib/utils";

const LABEL_TO_RANGE_ID: Record<string, AnalyticsRangeId> = {
  Today: "today",
  "Last 7 days": "last-7-days",
  "Last 30 days": "last-30-days",
  "This month": "this-month",
  "This year": "this-year",
  "Custom range": "custom",
};

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

function getGreetingPrefix(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

const subscribeNoop = () => () => {};

function DashboardLoadingSkeleton() {
  return (
    <SkeletonGroup label="Loading business dashboard" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-8 w-64" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-44" />
          <Skeleton className="h-11 w-32" />
        </div>
      </div>
      <Skeleton className="h-24 w-full rounded-2xl" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, idx) => (
          <Skeleton key={idx} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <Skeleton className="h-88 w-full rounded-2xl" />
        <Skeleton className="h-88 w-full rounded-2xl" />
      </div>
    </SkeletonGroup>
  );
}

export function DashboardOverviewView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const user = useAuthStore((s) => s.user);

  const greeting = useSyncExternalStore(
    subscribeNoop,
    () => getGreetingPrefix(new Date().getHours()),
    () => "Welcome back"
  );
  const [rangeLabel, setRangeLabel] = useState("Last 30 days");
  const [customStart, setCustomStart] = useState(() =>
    formatLocalDateISO(addDays(new Date(), -29))
  );
  const [customEnd, setCustomEnd] = useState(() =>
    formatLocalDateISO(new Date())
  );

  const rangeId = LABEL_TO_RANGE_ID[rangeLabel] ?? "last-30-days";
  const bounds = useMemo(
    () => resolveDateBounds(rangeId, customStart, customEnd),
    [customEnd, customStart, rangeId]
  );

  const summaryQuery = useQuery({
    queryKey: [
      "dashboard",
      activeBusinessId,
      "summary",
      bounds.from ?? "default",
      bounds.to ?? "default",
    ],
    queryFn: () =>
      apiClient.dashboard.summary(activeBusinessId!, {
        from: bounds.from,
        to: bounds.to,
      }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled:
      Boolean(activeBusinessId) &&
      (rangeId !== "custom" || bounds.customRangeValid),
  });

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "there";
  const pageTitle = activeBusiness ? `${greeting}, ${firstName}` : "Dashboard";
  const pageDescription = activeBusiness
    ? `${activeBusiness.businessName} · Daily sales, collections, orders and stock alerts`
    : "Daily sales, collections, orders and stock alerts in one clear view.";

  if (!isInitialized) {
    return <DashboardLoadingSkeleton />;
  }

  if (!activeBusinessId) {
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Today's pulse"
          title={pageTitle}
          description={pageDescription}
        />
        <PendingInvitationsPanel />
        <EmptyState
          icon={Store}
          title="No active business workspace selected"
          description="Select a business in the workspace switcher or complete onboarding to view live analytics and operations."
          action={{ label: "Create business", href: "/onboarding" }}
        />
      </div>
    );
  }

  if (summaryQuery.isLoading) {
    return <DashboardLoadingSkeleton />;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    const errMsg =
      summaryQuery.error instanceof ApiError
        ? summaryQuery.error.message
        : summaryQuery.error instanceof Error
          ? summaryQuery.error.message
          : "Unable to load live dashboard metrics.";
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Today's pulse"
          title={pageTitle}
          description={pageDescription}
        />
        <ErrorState
          title="Could not load dashboard overview"
          description={errMsg}
          action={
            <Button onClick={() => void summaryQuery.refetch()}>
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const revenueData = summary.revenueTrend.map((point) => ({
    label: point.label,
    revenue: paiseToRupees(point.valueMinor),
    previous: paiseToRupees(point.previousValueMinor),
  }));

  const primaryInsight =
    summary.insights.length > 0
      ? summary.insights.join(" ")
      : "Keep issuing invoices and recording payments to surface automated cashflow and stock insights.";

  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        eyebrow="Today's pulse"
        title={pageTitle}
        description={pageDescription}
      >
        <div className="flex flex-col items-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <DateRangePicker
              defaultValue={rangeLabel}
              onChange={setRangeLabel}
            />
            <Button asChild>
              <Link href="/invoices?new=1">
                <Plus className="size-4" />
                New invoice
              </Link>
            </Button>
          </div>
          {rangeId === "custom" ? (
            <div
              className="grid gap-2 rounded-xl border border-border bg-card p-2 sm:grid-cols-2"
              aria-label="Custom dashboard dates"
            >
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                From
                <Input
                  type="date"
                  value={customStart}
                  max={customEnd || undefined}
                  onChange={(event) => setCustomStart(event.target.value)}
                  invalid={!bounds.customRangeValid}
                />
              </label>
              <label className="grid gap-1 text-xs font-medium text-muted-foreground">
                To
                <Input
                  type="date"
                  value={customEnd}
                  min={customStart || undefined}
                  onChange={(event) => setCustomEnd(event.target.value)}
                  invalid={!bounds.customRangeValid}
                />
              </label>
              {!bounds.customRangeValid ? (
                <p
                  className="text-xs font-medium text-danger sm:col-span-2"
                  role="alert"
                >
                  End date must be on or after start date.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </PageHeader>

      <AIInsightCard
        title="Business insight"
        actions={
          <AIInsightActions
            overdueCount={summary.overdueInvoiceCount}
            stockAlertCount={summary.stockAlertCount}
          />
        }
      >
        {primaryInsight}
      </AIInsightCard>

      <section
        aria-label="Key business metrics"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
      >
        <StatCard
          label="Today's sales"
          value={formatINR(paiseToRupees(summary.todaySalesMinor))}
          change={summary.todaySalesGrowthPercent}
          comparison="vs yesterday"
          icon={IndianRupee}
          tone="primary"
        />
        <StatCard
          label="Period sales"
          value={formatINR(paiseToRupees(summary.grossSalesMinor))}
          change={summary.salesGrowthPercent}
          comparison={`vs previous ${summary.period.days}d`}
          icon={TrendingUp}
          tone="success"
        />
        <StatCard
          label="Collected payments"
          value={formatINR(paiseToRupees(summary.collectedMinor))}
          change={summary.collectedGrowthPercent}
          comparison={`vs previous ${summary.period.days}d`}
          icon={Wallet}
          tone="success"
        />
        <StatCard
          label="Pending payments"
          value={formatINR(paiseToRupees(summary.outstandingMinor))}
          comparison={
            summary.overdueInvoiceCount > 0
              ? `${summary.overdueInvoiceCount} overdue invoice${summary.overdueInvoiceCount === 1 ? "" : "s"}`
              : "No overdue invoices"
          }
          icon={Clock3}
          tone="warning"
        />
        <StatCard
          label="Total orders"
          value={String(summary.totalOrders)}
          comparison={`${summary.pendingOrders} awaiting completion`}
          icon={ShoppingCart}
          tone="info"
        />
        <StatCard
          label="Low stock alerts"
          value={String(summary.stockAlertCount)}
          comparison={`${summary.outOfStockCount} out of stock`}
          icon={AlertTriangle}
          tone="danger"
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <ChartCard
          title="Revenue overview"
          description="Issued sales across the selected window vs previous period"
          className="overflow-hidden"
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href="/analytics/sales">
                Detailed report <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          }
        >
          {revenueData.length > 0 ? (
            <div className="overflow-x-auto pb-2">
              <RevenueChart data={revenueData} />
            </div>
          ) : (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No sales data recorded in this range yet.
            </p>
          )}
        </ChartCard>

        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Top selling products</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Fastest-moving items in the active window
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/analytics/inventory">
                See all <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {summary.topProducts.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No product sales recorded in this period yet.
              </p>
            ) : (
              summary.topProducts.slice(0, 5).map((item, idx) => (
                <div
                  key={item.productId}
                  className="flex items-center gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-xs font-bold text-muted-foreground">
                    0{idx + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {item.sku} · {item.unitsSold} sold
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">
                      <CurrencyDisplay
                        amount={paiseToRupees(item.salesMinor)}
                      />
                    </p>
                    <div className="mt-1 flex justify-end">
                      <StatusBadge status={item.stockStatus} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Package className="size-4 text-warning" />
              Low stock items
            </CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/inventory">Inventory</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.lowStockProducts.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                All active products are above reorder levels.
              </p>
            ) : (
              summary.lowStockProducts.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {item.category} · {item.available} {item.unit} left
                      (reorder at {item.reorderLevel})
                    </p>
                  </div>
                  <StatusBadge status={item.stockStatus} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Recent orders</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/orders">Orders</Link>
            </Button>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {summary.recentOrders.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No orders recorded yet.
              </p>
            ) : (
              summary.recentOrders.slice(0, 5).map((order) => (
                <Link
                  key={order.id}
                  href={`/orders/${order.id}`}
                  className="flex items-center justify-between gap-3 py-3 transition-colors first:pt-0 last:pb-0 hover:bg-muted/30"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {order.customerName || "Customer"}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {order.orderNumber} · {formatDate(order.orderDate)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">
                      <CurrencyDisplay
                        amount={paiseToRupees(order.totalMinor)}
                      />
                    </p>
                    <div className="mt-1 flex justify-end">
                      <StatusBadge status={order.paymentStatus} />
                    </div>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Overdue & pending invoices</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link href="/invoices">Invoices</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.outstandingInvoices.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No unpaid or overdue invoices right now.
              </p>
            ) : (
              summary.outstandingInvoices.slice(0, 5).map((inv) => {
                const customerName = inv.customerName || "Customer";
                const balanceRupees = paiseToRupees(inv.balanceDueMinor);
                return (
                  <div
                    key={inv.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/invoices/${inv.id}`}
                        className="truncate text-sm font-semibold hover:text-primary"
                      >
                        {customerName}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {inv.invoiceNumber} · Due {formatDate(inv.dueDate)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-semibold">
                        <CurrencyDisplay amount={balanceRupees} />
                      </span>
                      <ReminderButton
                        invoiceId={inv.id}
                        customerId={inv.customerId}
                        customer={customerName}
                        invoiceNumber={inv.invoiceNumber}
                        amount={balanceRupees}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
