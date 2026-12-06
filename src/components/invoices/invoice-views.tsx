"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  Clock3,
  FilePlus2,
  FileText,
  RefreshCw,
  Send,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";

import { ReminderAction } from "@/components/payments";
import { Breadcrumbs, PageHeader } from "@/components/shared";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  EmptyState,
  ErrorState,
  PaymentStatusBadge,
  Skeleton,
  SkeletonGroup,
  buttonStyles,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  toFrontendBusiness,
  toFrontendCustomer,
  toFrontendInvoice,
  toFrontendOrder,
  toFrontendPayment,
  toFrontendProduct,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate, formatDateTime } from "@/lib/utils";
import { InvoiceActions } from "./invoice-actions";
import { InvoiceBuilder } from "./invoice-builder";
import { InvoicePreview } from "./invoice-preview";
import {
  fetchAllCustomers,
  fetchAllProducts,
  formatInvoiceApiErrorDescription,
} from "./invoice-utils";

export function NewInvoiceView({
  orderId,
  customerId,
}: {
  orderId?: string;
  customerId?: string;
}) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map((c) => toFrontendCustomer(c));
    },
  });

  const productsQuery = useQuery({
    queryKey: ["products", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllProducts((cursor) =>
        apiClient.products.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map(toFrontendProduct);
    },
  });

  const orderQuery = useQuery({
    queryKey: ["order", activeBusinessId, orderId],
    enabled: Boolean(activeBusinessId && orderId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId || !orderId) throw new Error("Missing order identifier");
      const backendOrder = await apiClient.orders.get(activeBusinessId, orderId);
      return toFrontendOrder(backendOrder);
    },
  });

  const pendingOrder = Boolean(orderId) && orderQuery.isPending;
  if (!isInitialized || (activeBusinessId && (customersQuery.isPending || productsQuery.isPending || pendingOrder))) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading invoice builder">
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace before creating an invoice."
        title="No active business"
      />
    );
  }

  if (customersQuery.isError || productsQuery.isError || (orderId && orderQuery.isError)) {
    const err = customersQuery.error ?? productsQuery.error ?? orderQuery.error;
    if (orderId && err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Create standalone invoice", href: "/invoices/new" }}
          description="The referenced order could not be found in this business."
          title="Source order not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void customersQuery.refetch();
              void productsQuery.refetch();
              if (orderId) void orderQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatInvoiceApiErrorDescription(
          err,
          "We could not load customers and products for the invoice builder."
        )}
        title="Unable to load invoice form"
      />
    );
  }

  const sourceOrder = orderId ? orderQuery.data : undefined;
  if (sourceOrder?.invoiceId) {
    return (
      <EmptyState
        action={{ label: "Open linked invoice", href: `/invoices/${sourceOrder.invoiceId}` }}
        description={`Order ${sourceOrder.orderNumber} already has an active invoice linked to it.`}
        title="Order already invoiced"
      />
    );
  }

  if (sourceOrder?.status === "cancelled") {
    return (
      <EmptyState
        action={{ label: "Back to order", href: `/orders/${sourceOrder.id}` }}
        description={`Order ${sourceOrder.orderNumber} was cancelled and cannot be invoiced.`}
        title="Cancelled orders cannot be invoiced"
      />
    );
  }

  const customersList = customersQuery.data ?? [];
  const validCustomerId = customersList.some((c) => c.id === customerId) ? customerId : undefined;

  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Invoices", href: "/invoices" }, { label: "Create invoice" }]} />
        <PageHeader
          description={
            sourceOrder
              ? `Billing order ${sourceOrder.orderNumber}. Review items, tax rate, and totals before saving or issuing.`
              : "Choose a customer, add products, and review stock and tax before saving or issuing."
          }
          eyebrow="Invoice builder"
          title="Create invoice"
        >
          <span className="hidden size-11 place-items-center rounded-lg bg-primary-soft text-primary sm:grid">
            <FilePlus2 className="size-5" />
          </span>
        </PageHeader>
      </div>

      <InvoiceBuilder
        customers={customersList}
        initialCustomerId={validCustomerId}
        products={productsQuery.data ?? []}
        sourceOrder={sourceOrder}
      />
    </div>
  );
}

export function InvoiceDetailView({ invoiceId }: { invoiceId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const invoiceQuery = useQuery({
    queryKey: ["invoice", activeBusinessId, invoiceId],
    enabled: Boolean(activeBusinessId && invoiceId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const backend = await apiClient.invoices.get(activeBusinessId, invoiceId);
      return toFrontendInvoice(backend);
    },
  });

  const invoice = invoiceQuery.data;

  const customerQuery = useQuery({
    queryKey: ["customer", activeBusinessId, invoice?.customerId],
    enabled: Boolean(activeBusinessId && invoice?.customerId),
    queryFn: async () => {
      if (!activeBusinessId || !invoice?.customerId) return null;
      try {
        const backendCustomer = await apiClient.customers.get(activeBusinessId, invoice.customerId);
        return toFrontendCustomer(backendCustomer);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });

  const businessQuery = useQuery({
    queryKey: ["business", activeBusinessId],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const backendBiz = await apiClient.businesses.get(activeBusinessId);
      return toFrontendBusiness(backendBiz);
    },
  });

  const orderQuery = useQuery({
    queryKey: ["order", activeBusinessId, invoice?.orderId],
    enabled: Boolean(activeBusinessId && invoice?.orderId),
    queryFn: async () => {
      if (!activeBusinessId || !invoice?.orderId) return null;
      try {
        const backendOrder = await apiClient.orders.get(activeBusinessId, invoice.orderId);
        return toFrontendOrder(backendOrder);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
  });

  const invoicePaymentsQuery = useQuery({
    queryKey: ["payments", activeBusinessId, "invoice", invoiceId],
    enabled: Boolean(activeBusinessId && invoiceId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const res = await apiClient.payments.list(activeBusinessId, {
        invoiceId,
        limit: 50,
      });
      return res.payments.map(toFrontendPayment);
    },
  });

  if (!isInitialized || (activeBusinessId && (invoiceQuery.isPending || businessQuery.isPending))) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading invoice details">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-14" />
        <Skeleton className="h-96" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to view this invoice."
        title="No active business"
      />
    );
  }

  if (invoiceQuery.isError) {
    const err = invoiceQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to invoices", href: "/invoices" }}
          description="This invoice could not be found in the active business workspace."
          title="Invoice not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void invoiceQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatInvoiceApiErrorDescription(err, "We could not load this invoice.")}
        title="Unable to load invoice"
      />
    );
  }

  if (!invoice || !businessQuery.data) return null;

  const customerName = customerQuery.data?.fullName ?? invoice.customerName ?? "Customer";
  const linkedOrder = orderQuery.data;

  const timelineItems = [
    {
      icon: FileText,
      title: "Invoice created",
      detail: formatDateTime(invoice.createdAt),
      tone: "bg-primary-soft text-primary",
    },
    ...(invoice.issuedAt
      ? [
          {
            icon: FileText,
            title: "Invoice issued",
            detail: formatDateTime(invoice.issuedAt),
            tone: "bg-success-soft text-success",
          },
        ]
      : []),
    {
      icon: Send,
      title: `Delivery ${invoice.deliveryStatus.replaceAll("_", " ")}`,
      detail: formatDateTime(invoice.updatedAt),
      tone: "bg-info-soft text-info",
    },
    ...(invoice.voidedAt
      ? [
          {
            icon: Ban,
            title: "Invoice voided",
            detail: formatDateTime(invoice.voidedAt),
            tone: "bg-danger-soft text-danger",
          },
        ]
      : [
          {
            icon: Clock3,
            title:
              invoice.status === "draft"
                ? "Draft invoice not yet issued"
                : invoice.balanceDue > 0
                  ? "Balance remains due"
                  : "Invoice settled",
            detail:
              invoice.balanceDue > 0
                ? `₹${invoice.balanceDue.toLocaleString("en-IN")} due by ${formatDate(invoice.dueDate)}`
                : formatDateTime(invoice.updatedAt),
            tone: invoice.balanceDue > 0 ? "bg-warning-soft text-warning" : "bg-success-soft text-success",
          },
        ]),
  ];

  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Invoices", href: "/invoices" }, { label: invoice.invoiceNumber }]} />
        <PageHeader
          description={`${customerName} · Created ${formatDateTime(invoice.createdAt)}`}
          eyebrow="Invoice details"
          title={invoice.invoiceNumber}
        />
      </div>

      <InvoiceActions customerName={customerName} invoice={invoice} />
      <InvoicePreview
        business={businessQuery.data}
        customer={customerQuery.data}
        invoice={invoice}
      />

      <section className="grid gap-5 xl:grid-cols-2">
        <Card>
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Payment status</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Amount paid, remaining balance and allocated payment receipts
              </p>
            </div>
            {invoice.status !== "draft" && invoice.status !== "cancelled" && invoice.balanceDue > 0 ? (
              <div className="flex flex-wrap gap-2">
                <ReminderAction
                  amount={invoice.balanceDue}
                  customerId={invoice.customerId}
                  customerName={customerName}
                  invoiceId={invoice.id}
                  invoiceNumber={invoice.invoiceNumber}
                />
                <Link
                  className={buttonStyles({ size: "sm" })}
                  href={`/payments/record?invoiceId=${invoice.id}&customerId=${invoice.customerId}`}
                >
                  Record payment
                </Link>
              </div>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount paid</span>
                <span className="font-semibold">₹{invoice.amountPaid.toLocaleString("en-IN")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Balance due</span>
                <span className="font-bold">₹{invoice.balanceDue.toLocaleString("en-IN")}</span>
              </div>
            </div>

            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Payment receipts
              </p>
              {invoicePaymentsQuery.isPending ? (
                <Skeleton className="h-14" />
              ) : invoicePaymentsQuery.isError ? (
                <p className="text-xs text-destructive">
                  Could not load payment receipts right now.
                </p>
              ) : (invoicePaymentsQuery.data ?? []).length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No payments recorded against this invoice yet.
                </p>
              ) : (
                <div className="divide-y divide-border rounded-lg border border-border">
                  {(invoicePaymentsQuery.data ?? []).map((payment) => {
                    const allocatedForInvoice =
                      payment.allocations?.find((a) => a.invoiceId === invoice.id)?.amount ??
                      payment.amount;
                    return (
                      <div
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                        key={payment.id}
                      >
                        <div className="min-w-0">
                          <p className="font-medium">
                            {payment.paymentNumber ?? payment.referenceNumber ?? "Payment"}
                          </p>
                          <p className="text-xs capitalize text-muted-foreground">
                            {payment.method.replaceAll("_", " ")} ·{" "}
                            {formatDateTime(payment.paymentDate)}
                            {payment.referenceNumber ? ` · Ref ${payment.referenceNumber}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 text-right">
                          <PaymentStatusBadge status={payment.status} />
                          <CurrencyDisplay amount={allocatedForInvoice} className="font-semibold" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Invoice timeline</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Audit trail of draft, issue, delivery, and settlement milestones
            </p>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4">
              {timelineItems.map((item, index) => (
                <li className="flex gap-3" key={`${item.title}-${index}`}>
                  <span className={`grid size-9 shrink-0 place-items-center rounded-full ${item.tone}`}>
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold">{item.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
            {linkedOrder ? (
              <Link
                className="mt-5 flex items-center gap-3 rounded-lg border border-border p-4 hover:bg-muted"
                href={`/orders/${linkedOrder.id}`}
              >
                <ShoppingBag className="size-5 text-primary" />
                <span>
                  <span className="block text-sm font-semibold">
                    Linked order {linkedOrder.orderNumber}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                    Open the originating order and its stock fulfilment timeline
                  </span>
                </span>
              </Link>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export function EditInvoiceView({ invoiceId }: { invoiceId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const invoiceQuery = useQuery({
    queryKey: ["invoice", activeBusinessId, invoiceId],
    enabled: Boolean(activeBusinessId && invoiceId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const backend = await apiClient.invoices.get(activeBusinessId, invoiceId);
      return toFrontendInvoice(backend);
    },
  });

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map((c) => toFrontendCustomer(c));
    },
  });

  const productsQuery = useQuery({
    queryKey: ["products", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllProducts((cursor) =>
        apiClient.products.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map(toFrontendProduct);
    },
  });

  if (
    !isInitialized ||
    (activeBusinessId &&
      (invoiceQuery.isPending || customersQuery.isPending || productsQuery.isPending))
  ) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading invoice editor">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to edit this invoice."
        title="No active business"
      />
    );
  }

  if (invoiceQuery.isError || customersQuery.isError || productsQuery.isError) {
    const err = invoiceQuery.error ?? customersQuery.error ?? productsQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to invoices", href: "/invoices" }}
          description="This invoice could not be found in the active business workspace."
          title="Invoice not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void invoiceQuery.refetch();
              void customersQuery.refetch();
              void productsQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatInvoiceApiErrorDescription(err, "We could not load this invoice for editing.")}
        title="Unable to load invoice"
      />
    );
  }

  const invoice = invoiceQuery.data;
  if (!invoice) return null;

  if (invoice.status !== "draft") {
    return (
      <div className="app-page-enter space-y-6">
        <Breadcrumbs
          items={[
            { label: "Invoices", href: "/invoices" },
            { label: invoice.invoiceNumber, href: `/invoices/${invoice.id}` },
            { label: "Edit" },
          ]}
        />
        <EmptyState
          action={{ label: "Back to invoice details", href: `/invoices/${invoice.id}` }}
          description={`Invoices in ${invoice.status.replaceAll("_", " ")} status are locked for audit integrity and cannot be edited.`}
          title={`${invoice.invoiceNumber} cannot be edited`}
        />
      </div>
    );
  }

  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: "Invoices", href: "/invoices" },
            { label: invoice.invoiceNumber, href: `/invoices/${invoice.id}` },
            { label: "Edit" },
          ]}
        />
        <PageHeader
          description="Update customer, dates, items, discount, or GST rate while the invoice is still a draft."
          eyebrow="Invoice builder"
          title={`Edit ${invoice.invoiceNumber}`}
        />
      </div>
      <InvoiceBuilder
        customers={customersQuery.data ?? []}
        initialInvoice={invoice}
        products={productsQuery.data ?? []}
      />
    </div>
  );
}
