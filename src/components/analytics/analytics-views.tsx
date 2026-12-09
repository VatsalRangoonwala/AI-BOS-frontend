"use client";

import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock3,
  CreditCard,
  IndianRupee,
  Package,
  Receipt,
  Repeat,
  ShoppingCart,
  Store,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { AnalyticsControls } from "@/components/analytics/analytics-controls";
import { AnalyticsDetail } from "@/components/analytics/analytics-detail";
import {
  useAnalyticsRange,
  useRegisterAnalyticsExport,
} from "@/components/analytics/analytics-range-provider";
import { InsightList } from "@/components/analytics/insight-list";
import {
  CategoryChart,
  ComparisonChart,
  RevenueChart,
} from "@/components/charts";
import { fetchAllInvoices } from "@/components/payments/payment-utils";
import {
  Breadcrumbs,
  ChartCard,
  PageHeader,
  StatCard,
  type DataRow,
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
  Skeleton,
  SkeletonGroup,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  paiseToRupees,
  toFrontendInvoice,
} from "@/lib/api-client";
import { downloadCsv } from "@/lib/csv";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatINR } from "@/lib/utils";
import type { AnalyticsGranularity } from "@/types";

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  upi: "UPI",
  bank_transfer: "Bank transfer",
  cash: "Cash",
  card: "Card",
  cheque: "Cheque",
  other: "Other",
};

const reportLinks = [
  {
    href: "/analytics/sales",
    title: "Sales report",
    description: "Product performance, invoice velocity and average ticket",
    icon: TrendingUp,
  },
  {
    href: "/analytics/inventory",
    title: "Inventory report",
    description: "Fast-moving SKUs, stock valuation and suggested reorder",
    icon: Package,
  },
  {
    href: "/analytics/customers",
    title: "Customer report",
    description: "Repeat buyers, acquisition trend and receivable concentration",
    icon: Users,
  },
  {
    href: "/analytics/payments",
    title: "Payment & receivables",
    description: "Collection efficiency, overdue dues and invoice ageing",
    icon: CreditCard,
  },
];

function AnalyticsSkeleton() {
  return (
    <SkeletonGroup label="Loading analytics report" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-8 w-56" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-48" />
          <Skeleton className="h-11 w-28" />
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-88 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </SkeletonGroup>
  );
}

function formatErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return fallback;
}

function AnalyticsQueryGuard({
  eyebrow,
  title,
  description,
  sectionLabel,
  isLoading,
  error,
  errorTitle,
  onRetry,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  sectionLabel?: string;
  isLoading: boolean;
  error: unknown;
  errorTitle: string;
  onRetry: () => void;
  children: React.ReactNode;
}) {
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { range, customRangeValid } = useAnalyticsRange();

  if (!isInitialized) {
    return <AnalyticsSkeleton />;
  }

  const headerBlock = (
    <div>
      {sectionLabel ? (
        <Breadcrumbs
          items={[
            { label: "Analytics", href: "/analytics" },
            { label: sectionLabel },
          ]}
        />
      ) : null}
      <PageHeader eyebrow={eyebrow} title={title} description={description}>
        <AnalyticsControls />
      </PageHeader>
    </div>
  );

  if (!activeBusinessId) {
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader eyebrow={eyebrow} title={title} description={description} />
        <EmptyState
          icon={Store}
          title="No active business workspace selected"
          description="Select or create a business workspace to view live analytics."
          action={{ label: "Create business", href: "/onboarding" }}
        />
      </div>
    );
  }

  if (range === "custom" && !customRangeValid) {
    return (
      <div className="app-page-enter space-y-6">
        {headerBlock}
        <EmptyState
          title="Choose a valid custom date range"
          description="Make sure the end date is on or after the start date (up to 10 years)."
        />
      </div>
    );
  }

  if (isLoading) {
    return <AnalyticsSkeleton />;
  }

  if (error) {
    return (
      <div className="app-page-enter space-y-6">
        {headerBlock}
        <ErrorState
          title={errorTitle}
          description={formatErrorMessage(
            error,
            "Unable to load analytics from the backend service."
          )}
          action={<Button onClick={onRetry}>Try again</Button>}
        />
      </div>
    );
  }

  return <>{children}</>;
}

export function AnalyticsOverviewView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { from, to, range, customRangeValid } = useAnalyticsRange();
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const rangeEnabled =
    Boolean(activeBusinessId) && (range !== "custom" || customRangeValid);

  const summaryQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "summary", from, to],
    queryFn: () =>
      apiClient.dashboard.summary(activeBusinessId!, { from, to }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const salesQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "sales", granularity, from, to],
    queryFn: () =>
      apiClient.dashboard.sales(activeBusinessId!, { granularity, from, to }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const summary = summaryQuery.data;
  const sales = salesQuery.data;

  const handleExport = useCallback(() => {
    if (!sales) return false;
    return downloadCsv(
      `analytics-overview-${from ?? "period"}-to-${to ?? "now"}`,
      [
        "Period",
        "Gross Sales (INR)",
        "Previous Period Sales (INR)",
        "Collected (INR)",
        "Outstanding (INR)",
        "Orders",
        "Invoices",
      ],
      sales.trend.map((point) => [
        point.label,
        paiseToRupees(point.valueMinor),
        paiseToRupees(point.previousValueMinor),
        paiseToRupees(point.collectedMinor),
        paiseToRupees(point.outstandingMinor),
        point.orderCount,
        point.invoiceCount,
      ])
    );
  }, [from, sales, to]);

  useRegisterAnalyticsExport(sales ? handleExport : null);

  const totalMethodAmountMinor = useMemo(
    () =>
      (summary?.paymentMethodTotals ?? []).reduce(
        (sum, item) => sum + item.amountMinor,
        0
      ),
    [summary]
  );

  return (
    <AnalyticsQueryGuard
      eyebrow="Business intelligence"
      title="Analytics"
      description="Understand what is selling, where cash is held up, and what needs your attention."
      isLoading={summaryQuery.isLoading || salesQuery.isLoading}
      error={summaryQuery.error || salesQuery.error}
      errorTitle="Could not load analytics overview"
      onRetry={() => {
        void summaryQuery.refetch();
        void salesQuery.refetch();
      }}
    >
      {summary && sales ? (
        <div className="app-page-enter space-y-6">
          <PageHeader
            eyebrow="Business intelligence"
            title="Analytics"
            description="Understand what is selling, where cash is held up, and what needs your attention."
          >
            <AnalyticsControls />
          </PageHeader>

          <InsightList insights={summary.insights} />

          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Gross sales"
              value={formatINR(paiseToRupees(sales.grossSalesMinor))}
              change={sales.salesGrowthPercent}
              comparison={`vs previous ${sales.period.days}d`}
              icon={IndianRupee}
              tone="primary"
            />
            <StatCard
              label="Collected"
              value={formatINR(paiseToRupees(sales.collectedMinor))}
              change={summary.collectedGrowthPercent}
              comparison={`${sales.collectionRatePercent.toFixed(1)}% collection rate`}
              icon={Wallet}
              tone="success"
            />
            <StatCard
              label="Average order value"
              value={formatINR(paiseToRupees(sales.averageOrderValueMinor))}
              comparison={`${sales.totalInvoices} issued invoice${sales.totalInvoices === 1 ? "" : "s"}`}
              icon={ShoppingCart}
              tone="info"
            />
            <StatCard
              label="Inventory retail value"
              value={formatINR(paiseToRupees(summary.inventoryRetailValueMinor))}
              comparison={`${summary.stockAlertCount} low or out of stock`}
              icon={Boxes}
              tone="warning"
            />
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.5fr_0.9fr]">
            <ChartCard
              title="Revenue trend"
              description="Issued sales compared with the previous period"
              className="overflow-hidden"
            >
              {sales.trend.length > 0 ? (
                <div className="overflow-x-auto pb-2">
                  <RevenueChart
                    data={sales.trend.map((item) => ({
                      label: item.label,
                      revenue: paiseToRupees(item.valueMinor),
                      previous: paiseToRupees(item.previousValueMinor),
                    }))}
                    granularity={granularity}
                    onGranularityChange={setGranularity}
                  />
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No revenue activity recorded in this window.
                </p>
              )}
            </ChartCard>
            <ChartCard
              title="Category breakdown"
              description="Share of invoiced sales by product category"
            >
              <CategoryChart
                data={sales.categoryBreakdown.map((item) => ({
                  name: item.category,
                  value: Number(item.sharePercent.toFixed(1)),
                }))}
              />
            </ChartCard>
          </section>

          <section className="grid gap-5 xl:grid-cols-[1.35fr_1fr]">
            <ChartCard
              title="Collected vs outstanding"
              description="Cash collected against unpaid invoice balances per period bucket"
              className="overflow-hidden"
            >
              {sales.trend.length > 0 ? (
                <div className="overflow-x-auto pb-2">
                  <ComparisonChart
                    data={sales.trend.map((point) => ({
                      label: point.label,
                      primary: paiseToRupees(point.collectedMinor),
                      secondary: paiseToRupees(point.outstandingMinor),
                    }))}
                    primaryLabel="Collected"
                    secondaryLabel="Outstanding"
                    valueFormat="currency"
                  />
                </div>
              ) : (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No collections or invoice balances recorded in this range.
                </p>
              )}
            </ChartCard>

            <Card>
              <CardHeader>
                <CardTitle>Payment methods</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {summary.paymentMethodTotals.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No completed payments recorded for this period yet.
                  </p>
                ) : (
                  summary.paymentMethodTotals.map((entry) => {
                    const share =
                      totalMethodAmountMinor > 0
                        ? Math.round(
                            (entry.amountMinor / totalMethodAmountMinor) * 100
                          )
                        : 0;
                    const label =
                      PAYMENT_METHOD_LABELS[entry.method] ?? entry.method;
                    return (
                      <div key={entry.method}>
                        <div className="mb-1.5 flex justify-between text-sm">
                          <span className="font-medium">
                            {label} ({entry.count})
                          </span>
                          <span className="font-semibold">
                            <CurrencyDisplay
                              amount={paiseToRupees(entry.amountMinor)}
                            />
                          </span>
                        </div>
                        <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${share}%` }}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {reportLinks.map((report) => {
              const Icon = report.icon;
              return (
                <Link
                  key={report.href}
                  href={report.href}
                  className="group rounded-2xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                      <Icon className="size-5" />
                    </span>
                    <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
                  </div>
                  <h2 className="mt-4 text-base font-semibold">{report.title}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {report.description}
                  </p>
                </Link>
              );
            })}
          </section>
        </div>
      ) : null}
    </AnalyticsQueryGuard>
  );
}

export function SalesAnalyticsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { from, to, range, customRangeValid } = useAnalyticsRange();
  const [granularity, setGranularity] = useState<AnalyticsGranularity>("day");
  const rangeEnabled =
    Boolean(activeBusinessId) && (range !== "custom" || customRangeValid);

  const salesQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "sales", granularity, from, to],
    queryFn: () =>
      apiClient.dashboard.sales(activeBusinessId!, { granularity, from, to }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const sales = salesQuery.data;

  const handleExport = useCallback(() => {
    if (!sales) return false;
    return downloadCsv(
      `sales-report-${from ?? "period"}-to-${to ?? "now"}`,
      [
        "Product",
        "SKU",
        "Category",
        "Units Sold",
        "Sales (INR)",
        "Available Stock",
        "Stock Status",
      ],
      sales.topProducts.map((item) => [
        item.name,
        item.sku,
        item.category,
        item.unitsSold,
        paiseToRupees(item.salesMinor),
        item.availableStock,
        item.stockStatus,
      ])
    );
  }, [from, sales, to]);

  useRegisterAnalyticsExport(sales ? handleExport : null);

  const productRows: DataRow[] = useMemo(
    () =>
      (sales?.topProducts ?? []).map((item) => ({
        id: item.productId,
        name: item.name,
        sku: item.sku,
        category: item.category,
        unitsSold: item.unitsSold,
        sales: paiseToRupees(item.salesMinor),
        availableStock: item.availableStock,
        stockStatus: item.stockStatus,
      })),
    [sales]
  );

  return (
    <AnalyticsQueryGuard
      eyebrow="Detailed report"
      title="Sales report"
      description="Product revenue, billing volume, and trend across periods."
      sectionLabel="Sales"
      isLoading={salesQuery.isLoading}
      error={salesQuery.error}
      errorTitle="Could not load sales analytics"
      onRetry={() => void salesQuery.refetch()}
    >
      {sales ? (
        <AnalyticsDetail
          title="Sales report"
          description="Product revenue, billing volume, and trend across periods."
          sectionLabel="Sales"
          stats={[
            {
              label: "Gross sales",
              value: formatINR(paiseToRupees(sales.grossSalesMinor)),
              change: sales.salesGrowthPercent,
              comparison: `vs previous ${sales.period.days}d`,
              icon: IndianRupee,
              tone: "primary",
            },
            {
              label: "Collected payments",
              value: formatINR(paiseToRupees(sales.collectedMinor)),
              comparison: `${sales.collectionRatePercent.toFixed(1)}% collection rate`,
              icon: Wallet,
              tone: "success",
            },
            {
              label: "Issued invoices",
              value: String(sales.totalInvoices),
              comparison: `${sales.totalOrders} total order${sales.totalOrders === 1 ? "" : "s"}`,
              icon: Receipt,
              tone: "info",
            },
            {
              label: "Average order value",
              value: formatINR(paiseToRupees(sales.averageOrderValueMinor)),
              comparison: `${sales.categoryBreakdown.length} active categories`,
              icon: ShoppingCart,
              tone: "warning",
            },
          ]}
          chartTitle="Sales revenue trend"
          chartDescription="Invoiced sales vs prior equivalent window"
          chartType="line"
          granularity={granularity}
          onGranularityChange={setGranularity}
          chartData={sales.trend.map((item) => ({
            label: item.label,
            revenue: paiseToRupees(item.valueMinor),
            previous: paiseToRupees(item.previousValueMinor),
          }))}
          tableTitle="Top products by revenue"
          tableDescription="Ranked by issued invoice line totals in the selected window"
          rows={productRows}
          columns={[
            { key: "name", label: "Product", priority: "primary" },
            { key: "sku", label: "SKU", priority: "secondary" },
            { key: "category", label: "Category", priority: "detail" },
            {
              key: "unitsSold",
              label: "Units sold",
              format: "number",
              align: "right",
            },
            {
              key: "sales",
              label: "Revenue",
              format: "currency",
              align: "right",
            },
            {
              key: "stockStatus",
              label: "Stock status",
              format: "status",
            },
          ]}
          searchKeys={["name", "sku", "category"]}
          viewBasePath="/products"
          emptyTitle="No product sales in this window"
          emptyDescription="Issue invoices or confirm orders to see top-selling SKUs here."
        />
      ) : null}
    </AnalyticsQueryGuard>
  );
}

export function InventoryAnalyticsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { from, to, range, customRangeValid } = useAnalyticsRange();
  const rangeEnabled =
    Boolean(activeBusinessId) && (range !== "custom" || customRangeValid);

  const inventoryQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "inventory", from, to],
    queryFn: () =>
      apiClient.dashboard.inventory(activeBusinessId!, {
        from,
        to,
        limit: 100,
      }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const inventory = inventoryQuery.data;

  const handleExport = useCallback(() => {
    if (!inventory) return false;
    return downloadCsv(
      `inventory-report-${from ?? "period"}-to-${to ?? "now"}`,
      [
        "Product",
        "SKU",
        "Category",
        "Unit",
        "On Hand",
        "Reserved",
        "Available",
        "Reorder Level",
        "Units Sold",
        "Weekly Velocity",
        "Suggested Reorder Qty",
        "Stock Status",
        "Cost Price (INR)",
        "Sale Price (INR)",
      ],
      inventory.items.map((item) => [
        item.name,
        item.sku,
        item.category,
        item.unit,
        item.onHand,
        item.reserved,
        item.available,
        item.reorderLevel,
        item.unitsSold,
        item.weeklyVelocity,
        item.suggestedReorderQty,
        item.stockStatus,
        paiseToRupees(item.costPriceMinor),
        paiseToRupees(item.salePriceMinor),
      ])
    );
  }, [from, inventory, to]);

  useRegisterAnalyticsExport(inventory ? handleExport : null);

  const rows: DataRow[] = useMemo(
    () =>
      (inventory?.items ?? []).map((item) => ({
        id: item.productId,
        name: item.name,
        sku: item.sku,
        category: item.category,
        available: item.available,
        reorderLevel: item.reorderLevel,
        unitsSold: item.unitsSold,
        suggestedReorderQty: item.suggestedReorderQty,
        retailValue: paiseToRupees(
          Math.max(item.onHand, 0) * item.salePriceMinor
        ),
        stockStatus: item.stockStatus,
      })),
    [inventory]
  );

  return (
    <AnalyticsQueryGuard
      eyebrow="Detailed report"
      title="Inventory report"
      description="Live stock value, velocity, and suggested reorder levels across products."
      sectionLabel="Inventory"
      isLoading={inventoryQuery.isLoading}
      error={inventoryQuery.error}
      errorTitle="Could not load inventory analytics"
      onRetry={() => void inventoryQuery.refetch()}
    >
      {inventory ? (
        <AnalyticsDetail
          title="Inventory report"
          description="Live stock value, velocity, and suggested reorder levels across products."
          sectionLabel="Inventory"
          stats={[
            {
              label: "Retail stock value",
              value: formatINR(paiseToRupees(inventory.retailValueMinor)),
              comparison: `Cost value ${formatINR(paiseToRupees(inventory.costValueMinor))}`,
              icon: IndianRupee,
              tone: "primary",
            },
            {
              label: "Total active SKUs",
              value: String(inventory.totalProducts),
              comparison: `${inventory.totalAvailable} units available (${inventory.totalReserved} reserved)`,
              icon: Boxes,
              tone: "info",
            },
            {
              label: "Low & out of stock",
              value: String(
                inventory.lowStockCount + inventory.outOfStockCount
              ),
              comparison: `${inventory.outOfStockCount} out of stock`,
              icon: AlertTriangle,
              tone: "danger",
            },
            {
              label: "Fast-moving SKUs",
              value: String(inventory.fastMovingCount),
              comparison: `Measured over ${inventory.period.days}d`,
              icon: Package,
              tone: "success",
            },
          ]}
          chartTitle="Stock valuation by category"
          chartDescription="Current retail value vs cost value across active product categories"
          chartType="bar"
          primaryLabel="Retail value"
          secondaryLabel="Cost value"
          valueFormat="currency"
          chartData={inventory.byCategory.map((category) => ({
            label: category.category,
            primary: paiseToRupees(category.retailValueMinor),
            secondary: paiseToRupees(category.costValueMinor),
          }))}
          tableTitle="Stock movement & reorder queue"
          tableDescription="Prioritized by units sold and stock risk across your catalog"
          rows={rows}
          columns={[
            { key: "name", label: "Product", priority: "primary" },
            { key: "category", label: "Category", priority: "secondary" },
            {
              key: "available",
              label: "Available",
              format: "number",
              align: "right",
            },
            {
              key: "unitsSold",
              label: "Sold",
              format: "number",
              align: "right",
            },
            {
              key: "suggestedReorderQty",
              label: "Suggested reorder",
              format: "number",
              align: "right",
            },
            {
              key: "retailValue",
              label: "Stock value",
              format: "currency",
              align: "right",
            },
            { key: "stockStatus", label: "Status", format: "status" },
          ]}
          searchKeys={["name", "sku", "category"]}
          filters={[
            { label: "In stock", value: "in_stock", key: "stockStatus" },
            { label: "Low stock", value: "low_stock", key: "stockStatus" },
            {
              label: "Out of stock",
              value: "out_of_stock",
              key: "stockStatus",
            },
          ]}
          viewBasePath="/products"
          emptyTitle="No inventory records found"
          emptyDescription="Add products in Inventory to track stock valuation and reorder velocity."
        />
      ) : null}
    </AnalyticsQueryGuard>
  );
}

export function CustomersAnalyticsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { from, to, range, customRangeValid } = useAnalyticsRange();
  const rangeEnabled =
    Boolean(activeBusinessId) && (range !== "custom" || customRangeValid);

  const customersQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "customers", from, to],
    queryFn: () =>
      apiClient.dashboard.customers(activeBusinessId!, {
        from,
        to,
        limit: 100,
      }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const customerData = customersQuery.data;

  const handleExport = useCallback(() => {
    if (!customerData) return false;
    return downloadCsv(
      `customer-report-${from ?? "period"}-to-${to ?? "now"}`,
      [
        "Customer",
        "Phone",
        "Email",
        "Orders",
        "Invoices",
        "Total Billed (INR)",
        "Total Paid (INR)",
        "Outstanding (INR)",
        "Overdue (INR)",
        "Status",
      ],
      customerData.topCustomers.map((customer) => [
        customer.name,
        customer.phone ?? "",
        customer.email ?? "",
        customer.orderCount,
        customer.invoiceCount,
        paiseToRupees(customer.totalBilledMinor),
        paiseToRupees(customer.totalPaidMinor),
        paiseToRupees(customer.outstandingMinor),
        paiseToRupees(customer.overdueMinor),
        customer.status,
      ])
    );
  }, [customerData, from, to]);

  useRegisterAnalyticsExport(customerData ? handleExport : null);

  const rows: DataRow[] = useMemo(
    () =>
      (customerData?.topCustomers ?? []).map((customer) => ({
        id: customer.customerId,
        name: customer.name,
        orders: customer.orderCount,
        invoices: customer.invoiceCount,
        billed: paiseToRupees(customer.totalBilledMinor),
        paid: paiseToRupees(customer.totalPaidMinor),
        outstanding: paiseToRupees(customer.outstandingMinor),
        status: customer.status,
      })),
    [customerData]
  );

  return (
    <AnalyticsQueryGuard
      eyebrow="Detailed report"
      title="Customer report"
      description="Buyer repeat behavior, acquisition trend, and receivable exposure."
      sectionLabel="Customers"
      isLoading={customersQuery.isLoading}
      error={customersQuery.error}
      errorTitle="Could not load customer analytics"
      onRetry={() => void customersQuery.refetch()}
    >
      {customerData ? (
        <AnalyticsDetail
          title="Customer report"
          description="Buyer repeat behavior, acquisition trend, and receivable exposure."
          sectionLabel="Customers"
          stats={[
            {
              label: "Total customers",
              value: String(customerData.totalCustomers),
              comparison: `${customerData.activeCustomers} active in range`,
              icon: Users,
              tone: "primary",
            },
            {
              label: "New customers",
              value: String(customerData.newCustomers),
              comparison: `${customerData.returningCustomers} returning buyers`,
              icon: UserPlus,
              tone: "success",
            },
            {
              label: "Total billed",
              value: formatINR(paiseToRupees(customerData.totalBilledMinor)),
              comparison: `${formatINR(paiseToRupees(customerData.totalPaidMinor))} collected`,
              icon: Repeat,
              tone: "info",
            },
            {
              label: "Outstanding balance",
              value: formatINR(paiseToRupees(customerData.outstandingMinor)),
              comparison: `${formatINR(paiseToRupees(customerData.overdueMinor))} overdue`,
              icon: IndianRupee,
              tone: "warning",
            },
          ]}
          chartTitle="Customer activity"
          chartDescription="New customers created vs returning customers with orders in the period"
          chartType="bar"
          primaryLabel="New customers"
          secondaryLabel="Returning"
          valueFormat="number"
          chartData={customerData.acquisitionTrend.map((point) => ({
            label: point.label,
            primary: point.newCustomers,
            secondary: point.returningCustomers,
          }))}
          tableTitle="Top customers by billing"
          tableDescription="Lifetime and period billing totals across customer ledgers"
          rows={rows}
          columns={[
            { key: "name", label: "Customer", priority: "primary" },
            {
              key: "orders",
              label: "Orders",
              format: "number",
              align: "right",
            },
            {
              key: "invoices",
              label: "Invoices",
              format: "number",
              align: "right",
            },
            {
              key: "billed",
              label: "Billed",
              format: "currency",
              align: "right",
            },
            {
              key: "paid",
              label: "Paid",
              format: "currency",
              align: "right",
            },
            {
              key: "outstanding",
              label: "Outstanding",
              format: "currency",
              align: "right",
            },
            { key: "status", label: "Status", format: "status" },
          ]}
          searchKeys={["name"]}
          viewBasePath="/customers"
          emptyTitle="No customers recorded yet"
          emptyDescription="Add customers and issue invoices to track repeat buying and dues."
        />
      ) : null}
    </AnalyticsQueryGuard>
  );
}

export function PaymentsAnalyticsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { from, to, range, customRangeValid } = useAnalyticsRange();
  const rangeEnabled =
    Boolean(activeBusinessId) && (range !== "custom" || customRangeValid);

  const salesQuery = useQuery({
    queryKey: ["analytics", activeBusinessId, "sales", "week", from, to],
    queryFn: () =>
      apiClient.dashboard.sales(activeBusinessId!, {
        granularity: "week",
        from,
        to,
      }),
    placeholderData: (prev) =>
      prev?.businessId === activeBusinessId ? prev : undefined,
    enabled: rangeEnabled,
  });

  const invoicesQuery = useQuery({
    queryKey: ["invoices", activeBusinessId, "analytics-receivables"],
    queryFn: () =>
      fetchAllInvoices((cursor) =>
        apiClient.invoices.list(activeBusinessId!, { limit: 100, cursor })
      ),
    enabled: Boolean(activeBusinessId),
  });

  const sales = salesQuery.data;
  const invoices = useMemo(
    () =>
      (invoicesQuery.data ?? [])
        .map(toFrontendInvoice)
        .filter((inv) => inv.status !== "draft" && inv.status !== "cancelled"),
    [invoicesQuery.data]
  );

  const handleExport = useCallback(() => {
    if (!invoices.length && !sales) return false;
    return downloadCsv(
      `payment-receivables-${from ?? "period"}-to-${to ?? "now"}`,
      [
        "Invoice Number",
        "Customer",
        "Invoice Date",
        "Due Date",
        "Total (INR)",
        "Paid (INR)",
        "Balance Due (INR)",
        "Status",
      ],
      invoices.map((inv) => [
        inv.invoiceNumber,
        inv.customerName || "Customer",
        inv.invoiceDate,
        inv.dueDate,
        inv.total,
        inv.amountPaid,
        inv.balanceDue,
        inv.status,
      ])
    );
  }, [from, invoices, sales, to]);

  useRegisterAnalyticsExport(sales ? handleExport : null);

  const rows: DataRow[] = useMemo(
    () =>
      invoices.map((inv) => ({
        id: inv.id,
        invoice: inv.invoiceNumber,
        customer: inv.customerName || "Customer",
        dueDate: inv.dueDate,
        total: inv.total,
        amountPaid: inv.amountPaid,
        balanceDue: inv.balanceDue,
        status: inv.status,
      })),
    [invoices]
  );

  return (
    <AnalyticsQueryGuard
      eyebrow="Detailed report"
      title="Payment & receivables"
      description="Collections vs outstanding dues across billing periods and issued invoices."
      sectionLabel="Payments"
      isLoading={salesQuery.isLoading || invoicesQuery.isLoading}
      error={salesQuery.error || invoicesQuery.error}
      errorTitle="Could not load payment analytics"
      onRetry={() => {
        void salesQuery.refetch();
        void invoicesQuery.refetch();
      }}
    >
      {sales ? (
        <AnalyticsDetail
          title="Payment & receivables"
          description="Collections vs outstanding dues across billing periods and issued invoices."
          sectionLabel="Payments"
          stats={[
            {
              label: "Collected in period",
              value: formatINR(paiseToRupees(sales.collectedMinor)),
              comparison: `${sales.collectionRatePercent.toFixed(1)}% collection rate`,
              icon: Wallet,
              tone: "success",
            },
            {
              label: "Total outstanding",
              value: formatINR(paiseToRupees(sales.outstandingMinor)),
              comparison: `${invoices.filter((i) => i.balanceDue > 0).length} open invoice(s)`,
              icon: IndianRupee,
              tone: "warning",
            },
            {
              label: "Overdue receivables",
              value: formatINR(paiseToRupees(sales.overdueMinor)),
              comparison: "Requires reminder or follow-up",
              icon: Clock3,
              tone: "danger",
            },
            {
              label: "Collection efficiency",
              value: `${sales.collectionRatePercent.toFixed(1)}%`,
              comparison: `Against ${formatINR(paiseToRupees(sales.grossSalesMinor))} gross sales`,
              icon: CreditCard,
              tone: "primary",
            },
          ]}
          chartTitle="Collections vs outstanding dues"
          chartDescription="Cash collected vs remaining invoice balance per bucket"
          chartType="bar"
          primaryLabel="Collected"
          secondaryLabel="Outstanding"
          valueFormat="currency"
          chartData={sales.trend.map((item) => ({
            label: item.label,
            primary: paiseToRupees(item.collectedMinor),
            secondary: paiseToRupees(item.outstandingMinor),
          }))}
          tableTitle="Issued invoice ageing & balances"
          tableDescription="Click any row to open the full invoice ledger and record or remind"
          rows={rows}
          columns={[
            { key: "invoice", label: "Invoice #", priority: "primary" },
            { key: "customer", label: "Customer", priority: "secondary" },
            { key: "dueDate", label: "Due date", format: "date" },
            {
              key: "total",
              label: "Total",
              format: "currency",
              align: "right",
            },
            {
              key: "amountPaid",
              label: "Paid",
              format: "currency",
              align: "right",
            },
            {
              key: "balanceDue",
              label: "Balance due",
              format: "currency",
              align: "right",
            },
            { key: "status", label: "Status", format: "status" },
          ]}
          searchKeys={["invoice", "customer", "status"]}
          filters={[
            { label: "Overdue", value: "overdue", key: "status" },
            { label: "Partial", value: "partial", key: "status" },
            { label: "Sent", value: "sent", key: "status" },
            { label: "Paid", value: "paid", key: "status" },
          ]}
          viewBasePath="/invoices"
          emptyTitle="No issued invoices found"
          emptyDescription="Issued invoices and their remaining receivable balances appear here."
        />
      ) : null}
    </AnalyticsQueryGuard>
  );
}
