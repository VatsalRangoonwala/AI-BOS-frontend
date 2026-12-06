"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowDownAZ, CircleAlert, RefreshCw, UserCheck, Users, WalletCards } from "lucide-react";
import { useMemo, useState } from "react";

import { formatPaymentApiErrorDescription } from "@/components/payments/payment-utils";
import {
  DataExplorer,
  StatCard,
  type DataColumn,
  type DataRow,
} from "@/components/shared";
import {
  Button,
  EmptyState,
  ErrorState,
  NativeSelect,
  Skeleton,
  SkeletonGroup,
} from "@/components/ui";
import { apiClient, toFrontendCustomer } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatINR } from "@/lib/utils";
import type { Customer } from "@/types";

const columns: DataColumn[] = [
  { key: "customer", label: "Customer", priority: "primary" },
  { key: "mobile", label: "Mobile number", priority: "secondary" },
  { key: "totalPurchases", label: "Total purchases", format: "currency", align: "right" },
  { key: "totalPaid", label: "Paid amount", format: "currency", align: "right" },
  { key: "outstanding", label: "Outstanding", format: "currency", align: "right" },
  { key: "lastTransaction", label: "Last transaction", format: "date" },
  { key: "status", label: "Status", format: "status" },
];

const filters = [
  { label: "All customers", value: "all", key: "segment" },
  { label: "Outstanding balance", value: "outstanding", key: "segment" },
  { label: "Fully paid", value: "fully_paid", key: "segment" },
  { label: "Recently active", value: "recently_active", key: "segment" },
  { label: "Inactive", value: "inactive", key: "segment" },
];

function customerSegment(customer: Customer, recentCutoffIso: string) {
  if (customer.status === "inactive") return "inactive";
  if (customer.outstandingBalance > 0) return "outstanding";
  if (customer.lastTransactionAt && customer.lastTransactionAt >= recentCutoffIso) {
    return "recently_active";
  }
  return "fully_paid";
}

export function CustomerExplorer() {
  const [sort, setSort] = useState("recent");
  const [referenceNowMs] = useState(() => Date.now());
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customersQuery = useInfiniteQuery({
    queryKey: ["customers", activeBusinessId],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.customers.list(activeBusinessId, {
        limit: 100,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const customerList = useMemo(() => {
    if (!customersQuery.data) return [];
    return customersQuery.data.pages.flatMap((page) =>
      page.customers.map((customer) => toFrontendCustomer(customer))
    );
  }, [customersQuery.data]);

  const rows = useMemo<DataRow[]>(() => {
    const recentCutoffIso = new Date(referenceNowMs - 30 * 86_400_000).toISOString();
    const sorted = [...customerList].sort((left, right) => {
      if (sort === "name") return left.fullName.localeCompare(right.fullName);
      if (sort === "outstanding") return right.outstandingBalance - left.outstandingBalance;
      if (sort === "purchases") return right.totalPurchases - left.totalPurchases;
      return (right.lastTransactionAt ?? "").localeCompare(left.lastTransactionAt ?? "");
    });

    return sorted.map((customer) => ({
      id: customer.id,
      customer: customer.fullName,
      mobile: customer.mobile,
      totalPurchases: customer.totalPurchases,
      totalPaid: customer.totalPaid,
      outstanding: customer.outstandingBalance,
      lastTransaction: customer.lastTransactionAt ?? "—",
      status: customer.status === "active" ? "Active" : "Inactive",
      segment: customerSegment(customer, recentCutoffIso),
    }));
  }, [customerList, referenceNowMs, sort]);

  const summary = useMemo(() => {
    const receivables = customerList.reduce((sum, c) => sum + c.outstandingBalance, 0);
    const outstandingCount = customerList.filter((c) => c.outstandingBalance > 0).length;
    const activeCount = customerList.filter((c) => c.status === "active").length;
    return {
      total: customerList.length,
      receivables,
      outstandingCount,
      activeCount,
    };
  }, [customerList]);

  if (!isInitialized || (activeBusinessId && customersQuery.isPending && !customersQuery.data)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading customers">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton className="h-24" key={index} />
          ))}
        </div>
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <EmptyState
        action={{ label: "Go to dashboard", href: "/" }}
        description="Select a business workspace before managing customers."
        title="No active business selected"
      />
    );
  }

  if (customersQuery.error) {
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void customersQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(
          customersQuery.error,
          "Could not load customers right now."
        )}
        title="Unable to load customers"
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="Customer summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Total customers"
          tone="primary"
          value={String(summary.total)}
        />
        <StatCard
          icon={WalletCards}
          label="Total receivables"
          tone="warning"
          value={formatINR(summary.receivables)}
        />
        <StatCard
          comparison="customers to follow up"
          icon={CircleAlert}
          label="Outstanding balances"
          tone="danger"
          value={String(summary.outstandingCount)}
        />
        <StatCard
          comparison="active accounts"
          icon={UserCheck}
          label="Active customers"
          tone="success"
          value={String(summary.activeCount)}
        />
      </section>

      <section aria-labelledby="customer-directory-title" className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight" id="customer-directory-title">
              Customer directory
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Search balances and open a complete customer record and live ledger.
            </p>
          </div>
          <label className="relative min-w-52">
            <span className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Sort customers
            </span>
            <ArrowDownAZ
              aria-hidden="true"
              className="pointer-events-none absolute bottom-3.5 left-3 z-10 size-4 text-muted-foreground"
            />
            <NativeSelect
              className="pl-9"
              onChange={(event) => setSort(event.target.value)}
              value={sort}
            >
              <option value="recent">Most recent</option>
              <option value="name">Name A–Z</option>
              <option value="outstanding">Highest outstanding</option>
              <option value="purchases">Highest purchases</option>
            </NativeSelect>
          </label>
        </div>

        <DataExplorer
          columns={columns}
          emptyAction={{ label: "Add first customer", href: "/customers/new" }}
          emptyDescription="Customer profiles keep invoices, payments and follow-ups connected."
          emptyTitle="Add your first customer"
          filters={filters}
          rows={rows}
          searchKeys={["customer", "mobile"]}
          searchPlaceholder="Search by name or mobile number…"
          viewBasePath="/customers"
        />

        {customersQuery.hasNextPage ? (
          <div className="flex justify-center pt-2">
            <Button
              disabled={customersQuery.isFetchingNextPage}
              isLoading={customersQuery.isFetchingNextPage}
              onClick={() => void customersQuery.fetchNextPage()}
              variant="outline"
            >
              Load more customers
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
