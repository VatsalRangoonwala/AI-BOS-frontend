"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";

import { CustomerForm } from "@/components/customers/customer-form";
import { CustomerProfile } from "@/components/customers/customer-profile";
import {
  fetchAllInvoices,
  fetchAllPayments,
  formatPaymentApiErrorDescription,
} from "@/components/payments/payment-utils";
import { Breadcrumbs, PageHeader } from "@/components/shared";
import { Button, EmptyState, ErrorState, Skeleton, SkeletonGroup } from "@/components/ui";
import {
  ApiError,
  apiClient,
  paiseToRupees,
  toFrontendCustomer,
  toFrontendCustomerLedgerEntry,
  toFrontendInvoice,
  toFrontendOrder,
  toFrontendPayment,
  type BackendOrder,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";

async function fetchAllCustomerOrders(businessId: string, customerId: string): Promise<BackendOrder[]> {
  const all: BackendOrder[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await apiClient.orders.list(businessId, {
      customerId,
      limit: 100,
      cursor,
    });
    all.push(...res.orders);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return all;
}

export function CustomerDetailView({ customerId }: { customerId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customerQuery = useQuery({
    queryKey: ["customer", activeBusinessId, customerId],
    enabled: Boolean(activeBusinessId && customerId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.customers.get(activeBusinessId, customerId);
    },
  });

  const ledgerQuery = useQuery({
    queryKey: ["customer-ledger", activeBusinessId, customerId],
    enabled: Boolean(activeBusinessId && customerId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.customers.getLedger(activeBusinessId, customerId, { limit: 100 });
    },
  });

  const invoicesQuery = useQuery({
    queryKey: ["invoices", activeBusinessId, "customer", customerId],
    enabled: Boolean(activeBusinessId && customerId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllInvoices((cursor) =>
        apiClient.invoices.list(activeBusinessId, {
          customerId,
          limit: 100,
          cursor,
        })
      );
      return raw.map(toFrontendInvoice);
    },
  });

  const ordersQuery = useQuery({
    queryKey: ["orders", activeBusinessId, "customer", customerId],
    enabled: Boolean(activeBusinessId && customerId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllCustomerOrders(activeBusinessId, customerId);
      return raw.map(toFrontendOrder);
    },
  });

  const paymentsQuery = useQuery({
    queryKey: ["payments", activeBusinessId, "customer", customerId],
    enabled: Boolean(activeBusinessId && customerId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllPayments((cursor) =>
        apiClient.payments.list(activeBusinessId, {
          customerId,
          limit: 100,
          cursor,
        })
      );
      return raw.map(toFrontendPayment);
    },
  });

  if (
    !isInitialized ||
    (activeBusinessId && (customerQuery.isPending || ledgerQuery.isPending))
  ) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading customer profile">
        <Skeleton className="h-32" />
        <Skeleton className="h-12" />
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to view this customer profile."
        title="No active business"
      />
    );
  }

  if (customerQuery.isError) {
    const err = customerQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to customers", href: "/customers" }}
          description="This customer could not be found or was archived."
          title="Customer not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void customerQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(err, "Could not load customer profile.")}
        title="Unable to load customer"
      />
    );
  }

  if (!customerQuery.data) return null;

  const customer = toFrontendCustomer(customerQuery.data, ledgerQuery.data);
  const ledger = (ledgerQuery.data?.entries ?? []).map(toFrontendCustomerLedgerEntry);
  const unallocatedCredit = ledgerQuery.data
    ? paiseToRupees(ledgerQuery.data.unallocatedCreditMinor)
    : 0;
  const overdueAmount = ledgerQuery.data
    ? paiseToRupees(ledgerQuery.data.overdueMinor)
    : 0;

  return (
    <div className="space-y-4">
      <Breadcrumbs items={[{ label: "Customers", href: "/customers" }, { label: customer.fullName }]} />
      <CustomerProfile
        customer={customer}
        invoices={invoicesQuery.data ?? []}
        ledger={ledger}
        orders={ordersQuery.data ?? []}
        overdueAmount={overdueAmount}
        payments={paymentsQuery.data ?? []}
        unallocatedCredit={unallocatedCredit}
      />
    </div>
  );
}

export function EditCustomerView({ customerId }: { customerId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customerQuery = useQuery({
    queryKey: ["customer", activeBusinessId, customerId],
    enabled: Boolean(activeBusinessId && customerId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.customers.get(activeBusinessId, customerId);
    },
  });

  if (!isInitialized || (activeBusinessId && customerQuery.isPending)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading customer details">
        <Skeleton className="h-14" />
        <Skeleton className="h-96" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace before editing a customer."
        title="No active business"
      />
    );
  }

  if (customerQuery.isError) {
    const err = customerQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to customers", href: "/customers" }}
          description="This customer could not be found in the active business workspace."
          title="Customer not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void customerQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(err, "Could not load customer details.")}
        title="Unable to load customer"
      />
    );
  }

  if (!customerQuery.data) return null;

  const customer = toFrontendCustomer(customerQuery.data);

  return (
    <div className="space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: "Customers", href: "/customers" },
            { label: customer.fullName, href: `/customers/${customer.id}` },
            { label: "Edit" },
          ]}
        />
        <PageHeader
          description="Update contact, billing and account notes synced across invoices and ledgers."
          eyebrow="Customer profile"
          title={`Edit ${customer.fullName}`}
        />
      </div>
      <CustomerForm customer={customer} />
    </div>
  );
}
