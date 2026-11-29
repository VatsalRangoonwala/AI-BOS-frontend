"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import {
  CircleDollarSign,
  Clock3,
  Files,
  ReceiptIndianRupee,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useMemo } from "react";

import { DataExplorer, StatCard } from "@/components/shared";
import { Button, ErrorState, Skeleton, SkeletonGroup } from "@/components/ui";
import { apiClient, toFrontendInvoice } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatInvoiceApiErrorDescription } from "./invoice-utils";

export function InvoiceExplorer() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const invoicesQuery = useInfiniteQuery({
    queryKey: ["invoices", activeBusinessId],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) {
        throw new Error("No active business selected");
      }
      return apiClient.invoices.list(activeBusinessId, {
        limit: 100,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const invoiceRecords = useMemo(() => {
    if (!invoicesQuery.data) return [];
    return invoicesQuery.data.pages.flatMap((page) => page.invoices.map(toFrontendInvoice));
  }, [invoicesQuery.data]);

  const rows = useMemo(
    () =>
      [...invoiceRecords]
        .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))
        .map((invoice) => ({
          id: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          customer: invoice.customerName ?? "Customer",
          date: invoice.invoiceDate,
          dueDate: invoice.dueDate,
          amount: invoice.total,
          status: invoice.status.replaceAll("_", " "),
          delivery: invoice.deliveryStatus.replaceAll("_", " "),
        })),
    [invoiceRecords]
  );

  const summary = useMemo(() => {
    const activeIssued = invoiceRecords.filter(
      (invoice) => invoice.status !== "draft" && invoice.status !== "cancelled"
    );
    const total = activeIssued.reduce((sum, invoice) => sum + invoice.total, 0);
    const paid = activeIssued.reduce((sum, invoice) => sum + invoice.amountPaid, 0);
    const outstanding = activeIssued.reduce((sum, invoice) => sum + invoice.balanceDue, 0);
    const partial = invoiceRecords
      .filter((invoice) => invoice.status === "partially_paid")
      .reduce((sum, invoice) => sum + invoice.balanceDue, 0);
    const overdue = invoiceRecords
      .filter((invoice) => invoice.status === "overdue")
      .reduce((sum, invoice) => sum + invoice.balanceDue, 0);

    return { total, paid, outstanding, partial, overdue };
  }, [invoiceRecords]);

  if (!isInitialized || (activeBusinessId && invoicesQuery.isPending)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading invoices">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton className="h-24" key={index} />
          ))}
        </div>
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to view invoices."
        title="No active business"
      />
    );
  }

  if (invoicesQuery.isError) {
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void invoicesQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatInvoiceApiErrorDescription(
          invoicesQuery.error,
          "We could not load invoices for this business."
        )}
        title="Unable to load invoices"
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="Invoice summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={Files}
          label="Total invoiced"
          tone="primary"
          value={`₹${summary.total.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={ShieldCheck}
          label="Paid"
          tone="success"
          value={`₹${summary.paid.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={CircleDollarSign}
          label="Partially paid"
          tone="warning"
          value={`₹${summary.partial.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={ReceiptIndianRupee}
          label="Outstanding"
          tone="info"
          value={`₹${summary.outstanding.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={Clock3}
          label="Overdue"
          tone="danger"
          value={`₹${summary.overdue.toLocaleString("en-IN")}`}
        />
      </section>

      <DataExplorer
        columns={[
          { key: "invoiceNumber", label: "Invoice", priority: "primary" },
          { key: "customer", label: "Customer", priority: "secondary" },
          { key: "date", label: "Date", format: "date" },
          { key: "dueDate", label: "Due date", format: "date" },
          { key: "amount", label: "Amount", format: "currency", align: "right" },
          { key: "status", label: "Status", format: "status" },
          { key: "delivery", label: "Delivery", format: "status" },
        ]}
        dateFilter={{ key: "date", label: "Invoice date" }}
        emptyAction={{ label: "Create your first invoice", href: "/invoices/new" }}
        emptyDescription="Create an invoice to start tracking sales and payment balances."
        emptyTitle="No invoices yet"
        filters={[
          { label: "All statuses", value: "all", key: "status", groupLabel: "status" },
          { label: "Draft", value: "draft", key: "status" },
          { label: "Sent", value: "sent", key: "status" },
          { label: "Partially paid", value: "partially paid", key: "status" },
          { label: "Paid", value: "paid", key: "status" },
          { label: "Overdue", value: "overdue", key: "status" },
          { label: "Cancelled", value: "cancelled", key: "status" },
        ]}
        rows={rows}
        searchKeys={["invoiceNumber", "customer"]}
        searchPlaceholder="Search invoice or customer…"
        viewBasePath="/invoices"
      />

      {invoicesQuery.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            isLoading={invoicesQuery.isFetchingNextPage}
            onClick={() => void invoicesQuery.fetchNextPage()}
            variant="outline"
          >
            Load more invoices
          </Button>
        </div>
      ) : null}
    </div>
  );
}
