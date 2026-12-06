"use client";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  CreditCard,
  Landmark,
  MessageCircle,
  Plus,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Split,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import {
  OutstandingPaymentsList,
  type OutstandingPaymentRow,
} from "@/components/payments/outstanding-list";
import { PaymentForm } from "@/components/payments/payment-form";
import { ReminderManager, type ReminderView } from "@/components/payments/reminder-manager";
import { useToast } from "@/components/providers/toast-provider";
import { StatCard } from "@/components/shared";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  Field,
  FieldError,
  FieldLabel,
  Input,
  InvoiceStatusBadge,
  NativeSelect,
  PaymentStatusBadge,
  Skeleton,
  SkeletonGroup,
  Textarea,
  buttonStyles,
} from "@/components/ui";
import {
  apiClient,
  paiseToRupees,
  rupeesToPaise,
  toFrontendCustomer,
  toFrontendInvoice,
  toFrontendPayment,
  toFrontendPaymentReminder,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate, formatDateTime } from "@/lib/utils";
import type {
  Invoice,
  Payment,
  PaymentMethod,
  PaymentTransactionStatus,
  ReminderChannel,
  ReminderStatus,
} from "@/types";
import {
  createIdempotencyKey,
  fetchAllCustomers,
  fetchAllInvoices,
  fetchAllOpenInvoices,
  fetchAllPayments,
  formatPaymentApiErrorDescription,
  invalidatePaymentQueries,
} from "./payment-utils";

const methodIcon = {
  cash: Banknote,
  upi: Smartphone,
  card: CreditCard,
  bank_transfer: Landmark,
  other: WalletCards,
};

function currentMonthPrefix(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

function defaultReminderDateTimeInput(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  const year = tomorrow.getFullYear();
  const month = String(tomorrow.getMonth() + 1).padStart(2, "0");
  const day = String(tomorrow.getDate()).padStart(2, "0");
  const hours = String(tomorrow.getHours()).padStart(2, "0");
  const minutes = String(tomorrow.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function NoActiveBusinessCard() {
  return (
    <EmptyState
      action={{ label: "Go to dashboard", href: "/" }}
      description="Select or switch into a business account before viewing payments and collections."
      title="No active business selected"
    />
  );
}

export function PaymentsOverviewView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const paymentsQuery = useQuery({
    queryKey: ["payments", activeBusinessId, "overview"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllPayments((cursor) =>
        apiClient.payments.list(activeBusinessId, { limit: 100, cursor })
      );
      return raw.map(toFrontendPayment);
    },
  });

  const invoicesQuery = useQuery({
    queryKey: ["invoices", activeBusinessId, "overview"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllInvoices((cursor) =>
        apiClient.invoices.list(activeBusinessId, { limit: 100, cursor })
      );
      return raw.map(toFrontendInvoice);
    },
  });

  const analytics = useMemo(() => {
    const paymentList = paymentsQuery.data ?? [];
    const invoiceList = invoicesQuery.data ?? [];
    const monthPrefix = currentMonthPrefix();

    const completedPayments = paymentList.filter((p) => p.status === "completed");
    const collected = completedPayments.reduce((sum, p) => sum + p.amount, 0);

    const openInvoices = invoiceList.filter(
      (inv) => inv.status !== "draft" && inv.status !== "cancelled" && inv.balanceDue > 0
    );
    const outstanding = openInvoices.reduce((sum, inv) => sum + inv.balanceDue, 0);
    const overdue = openInvoices
      .filter((inv) => inv.status === "overdue")
      .reduce((sum, inv) => sum + inv.balanceDue, 0);
    const partialCount = openInvoices.filter((inv) => inv.status === "partially_paid").length;

    const monthPayments = completedPayments
      .filter((p) => p.paymentDate.startsWith(monthPrefix))
      .reduce((sum, p) => sum + p.amount, 0);

    const recentPayments = [...paymentList]
      .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate))
      .slice(0, 6);

    const topOutstanding = [...openInvoices]
      .sort((a, b) => b.balanceDue - a.balanceDue)
      .slice(0, 4);

    const methodTotals = completedPayments.reduce<Record<string, number>>((acc, payment) => {
      acc[payment.method] = (acc[payment.method] ?? 0) + payment.amount;
      return acc;
    }, {});

    const collectibleTotal = collected + outstanding;
    const collectionRate =
      collectibleTotal > 0 ? Math.round((collected / collectibleTotal) * 100) : 0;

    return {
      collected,
      outstanding,
      overdue,
      monthPayments,
      partialCount,
      recentPayments,
      topOutstanding,
      methodTotals,
      collectionRate,
    };
  }, [paymentsQuery.data, invoicesQuery.data]);

  if (!isInitialized || (activeBusinessId && (paymentsQuery.isPending || invoicesQuery.isPending))) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading payment summary">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton className="h-24" key={index} />
          ))}
        </div>
        <div className="grid gap-5 xl:grid-cols-2">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return <NoActiveBusinessCard />;
  }

  if (paymentsQuery.error || invoicesQuery.error) {
    const err = paymentsQuery.error ?? invoicesQuery.error;
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void paymentsQuery.refetch();
              void invoicesQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(err, "Could not load payment overview.")}
        title="Unable to load payments"
      />
    );
  }

  const methodEntries = Object.entries(analytics.methodTotals);

  return (
    <div className="space-y-6">
      <section aria-label="Payment summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={WalletCards}
          label="Total collected"
          tone="success"
          value={`₹${analytics.collected.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={ReceiptIndianRupee}
          label="Outstanding dues"
          tone="warning"
          value={`₹${analytics.outstanding.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue amount"
          tone="danger"
          value={`₹${analytics.overdue.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={CircleDollarSign}
          label="Payments this month"
          tone="info"
          value={`₹${analytics.monthPayments.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={Clock3}
          label="Partially paid invoices"
          tone="primary"
          value={String(analytics.partialCount)}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Recent payments</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Latest receipts recorded by your team
              </p>
            </div>
            <Link
              className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary"
              href="/payments/history"
            >
              View all <ArrowRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="divide-y divide-border">
            {analytics.recentPayments.length > 0 ? (
              analytics.recentPayments.map((payment) => {
                const MethodIcon = methodIcon[payment.method] ?? WalletCards;
                const targetLabel = payment.invoiceNumber
                  ? payment.invoiceNumber
                  : (payment.unallocatedAmount ?? 0) > 0
                    ? "Unallocated credit"
                    : payment.paymentNumber ?? "Receipt";
                return (
                  <div
                    className="flex items-center gap-3 py-4 first:pt-0 last:pb-0"
                    key={payment.id}
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                      <MethodIcon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        className="block truncate font-semibold text-primary hover:underline"
                        href={`/customers/${payment.customerId}`}
                      >
                        {payment.customerName ?? "Customer"}
                      </Link>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {payment.paymentNumber ? `${payment.paymentNumber} · ` : ""}
                        {targetLabel} · {formatDateTime(payment.paymentDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <CurrencyDisplay amount={payment.amount} className="font-bold" />
                      <p className="mt-1 text-xs capitalize text-muted-foreground">
                        {payment.method.replaceAll("_", " ")}
                      </p>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                No payments recorded yet.{" "}
                <Link className="font-semibold text-primary underline" href="/payments/record">
                  Record the first payment
                </Link>
                .
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment methods</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Collected amount by method</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {methodEntries.length > 0 ? (
              methodEntries.map(([method, amount]) => {
                const MethodIcon = methodIcon[method as keyof typeof methodIcon] ?? WalletCards;
                const percent = analytics.collected
                  ? Math.round((amount / analytics.collected) * 100)
                  : 0;
                return (
                  <div className="rounded-lg border border-border p-3" key={method}>
                    <div className="flex items-center gap-3">
                      <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary">
                        <MethodIcon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold capitalize">
                          {method.replaceAll("_", " ")}
                        </p>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>
                      <div className="text-right">
                        <CurrencyDisplay amount={amount} className="text-sm font-bold" />
                        <p className="text-xs text-muted-foreground">{percent}%</p>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                Payment method breakdown appears as payments are recorded.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.75fr)]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Outstanding invoices</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Prioritise overdue and larger balances
              </p>
            </div>
            <Link
              className="inline-flex min-h-10 items-center gap-1 text-sm font-semibold text-primary"
              href="/payments/outstanding"
            >
              View all <ArrowRight className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {analytics.topOutstanding.length > 0 ? (
              analytics.topOutstanding.map((invoice) => (
                <div
                  className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center"
                  key={invoice.id}
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      className="font-semibold text-primary hover:underline"
                      href={`/customers/${invoice.customerId}`}
                    >
                      {invoice.customerName ?? "Customer"}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <Link className="hover:underline" href={`/invoices/${invoice.id}`}>
                        {invoice.invoiceNumber}
                      </Link>{" "}
                      · Due {formatDate(invoice.dueDate)}
                    </p>
                  </div>
                  <InvoiceStatusBadge status={invoice.status} />
                  <CurrencyDisplay amount={invoice.balanceDue} className="font-bold" />
                  <Link
                    className={buttonStyles({ size: "sm" })}
                    href={`/payments/record?invoiceId=${invoice.id}&customerId=${invoice.customerId}`}
                  >
                    Record
                  </Link>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                All issued invoices are settled right now.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Collection health</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Connected invoice balances</p>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg bg-success-soft p-4 text-success">
              <p className="text-xs font-semibold uppercase tracking-wide">Collection rate</p>
              <p className="mt-1 text-3xl font-bold">{analytics.collectionRate}%</p>
              <p className="mt-2 text-xs leading-5">
                Calculated from live recorded receipts and remaining issued invoice balances.
              </p>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Link
                className={buttonStyles({ variant: "outline", size: "sm", block: true })}
                href="/payment-reminders"
              >
                Reminders
              </Link>
              <Link
                className={buttonStyles({ variant: "outline", size: "sm", block: true })}
                href="/payments/outstanding"
              >
                Outstanding
              </Link>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

function AllocatePaymentDialogContent({
  businessId,
  payment,
  onClose,
}: {
  businessId: string;
  payment: Payment;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [allocInputs, setAllocInputs] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [formError, setFormError] = useState<string | null>(null);

  const openInvoicesQuery = useQuery({
    queryKey: ["invoices", businessId, "customer-open", payment.customerId],
    queryFn: () => fetchAllOpenInvoices(businessId, payment.customerId),
  });

  const openInvoices = useMemo(() => openInvoicesQuery.data ?? [], [openInvoicesQuery.data]);
  const unallocatedMinor = rupeesToPaise(payment.unallocatedAmount ?? 0);

  const parsedEntries = useMemo(() => {
    return openInvoices
      .map((invoice) => {
        const raw = allocInputs[invoice.id] ?? "";
        const numeric = raw.trim() === "" ? 0 : Number(raw);
        const amountMinor = Number.isFinite(numeric) && numeric > 0 ? rupeesToPaise(numeric) : 0;
        return { invoice, amountMinor };
      })
      .filter((entry) => entry.amountMinor > 0);
  }, [openInvoices, allocInputs]);

  const totalDraftMinor = parsedEntries.reduce((sum, entry) => sum + entry.amountMinor, 0);
  const remainingUnallocatedMinor = Math.max(0, unallocatedMinor - totalDraftMinor);

  const handleFillInvoice = (invoice: Invoice) => {
    const currentThisMinor = rupeesToPaise(Number(allocInputs[invoice.id] || 0) || 0);
    const availableForThisMinor = Math.max(0, unallocatedMinor - (totalDraftMinor - currentThisMinor));
    const fillMinor = Math.min(availableForThisMinor, rupeesToPaise(invoice.balanceDue));
    setAllocInputs((prev) => ({
      ...prev,
      [invoice.id]: fillMinor > 0 ? String(paiseToRupees(fillMinor)) : "",
    }));
    setFormError(null);
    setIdempotencyKey(createIdempotencyKey());
  };

  const handleSubmit = async () => {
    if (parsedEntries.length === 0) {
      setFormError("Enter a positive amount for at least one invoice.");
      return;
    }
    if (totalDraftMinor > unallocatedMinor) {
      setFormError(
        `Total allocation exceeds available unallocated credit (₹${paiseToRupees(unallocatedMinor).toLocaleString("en-IN")}).`
      );
      return;
    }
    for (const entry of parsedEntries) {
      if (entry.amountMinor > rupeesToPaise(entry.invoice.balanceDue)) {
        setFormError(
          `${entry.invoice.invoiceNumber} allocation cannot exceed ₹${entry.invoice.balanceDue.toLocaleString("en-IN")}.`
        );
        return;
      }
    }

    setFormError(null);
    setSubmitting(true);
    try {
      await apiClient.payments.allocate(
        businessId,
        payment.id,
        {
          allocations: parsedEntries.map((entry) => ({
            invoiceId: entry.invoice.id,
            amountMinor: entry.amountMinor,
          })),
        },
        {
          idempotencyKey,
          version: payment.version ?? 1,
        }
      );

      await invalidatePaymentQueries(queryClient, businessId, {
        customerId: payment.customerId,
        invoiceIds: parsedEntries.map((entry) => entry.invoice.id),
        paymentId: payment.id,
      });

      toast({
        title: "Payment allocated",
        description: `Applied ₹${paiseToRupees(totalDraftMinor).toLocaleString("en-IN")} across ${parsedEntries.length} ${parsedEntries.length === 1 ? "invoice" : "invoices"}.`,
        variant: "success",
      });
      onClose();
    } catch (error) {
      setFormError(
        formatPaymentApiErrorDescription(
          error,
          "Could not allocate payment credit. Refresh and try again."
        )
      );
      await invalidatePaymentQueries(queryClient, businessId, {
        customerId: payment.customerId,
        paymentId: payment.id,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Allocate unallocated credit</DialogTitle>
        <DialogDescription>
          Apply {payment.paymentNumber ?? "this payment"} from{" "}
          {payment.customerName ?? "customer"} (₹
          {(payment.unallocatedAmount ?? 0).toLocaleString("en-IN")} unallocated) to open invoices.
        </DialogDescription>
      </DialogHeader>

      {openInvoicesQuery.isPending ? (
        <SkeletonGroup className="space-y-3 py-2" label="Loading customer open invoices">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </SkeletonGroup>
      ) : openInvoicesQuery.error ? (
        <ErrorState
          action={
            <Button onClick={() => void openInvoicesQuery.refetch()} size="sm" variant="outline">
              Retry
            </Button>
          }
          description={formatPaymentApiErrorDescription(
            openInvoicesQuery.error,
            "Failed to load customer open invoices."
          )}
          title="Could not load open invoices"
        />
      ) : openInvoices.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
          This customer has no issued invoices with remaining balance due right now.
        </div>
      ) : (
        <div className="max-h-72 space-y-3 overflow-y-auto pr-1">
          {openInvoices.map((invoice) => (
            <div
              className="flex flex-col gap-2 rounded-lg border border-border p-3 sm:flex-row sm:items-center"
              key={invoice.id}
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{invoice.invoiceNumber}</p>
                <p className="text-xs text-muted-foreground">
                  Due {formatDate(invoice.dueDate)} · Balance ₹
                  {invoice.balanceDue.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Input
                  aria-label={`Allocate amount for ${invoice.invoiceNumber}`}
                  className="w-32 text-right"
                  inputMode="decimal"
                  max={invoice.balanceDue}
                  min={0}
                  onChange={(event) => {
                    setAllocInputs((prev) => ({
                      ...prev,
                      [invoice.id]: event.target.value,
                    }));
                    setFormError(null);
                    setIdempotencyKey(createIdempotencyKey());
                  }}
                  placeholder="0.00"
                  step="0.01"
                  type="number"
                  value={allocInputs[invoice.id] ?? ""}
                />
                <Button
                  disabled={submitting}
                  onClick={() => handleFillInvoice(invoice)}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  Fill
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs">
        <span className="text-muted-foreground">
          Allocating:{" "}
          <strong className="text-foreground">
            ₹{paiseToRupees(totalDraftMinor).toLocaleString("en-IN")}
          </strong>
        </span>
        <span className="text-muted-foreground">
          Remaining credit:{" "}
          <strong className="text-foreground">
            ₹{paiseToRupees(remainingUnallocatedMinor).toLocaleString("en-IN")}
          </strong>
        </span>
      </div>

      {formError ? <FieldError>{formError}</FieldError> : null}

      <DialogFooter>
        <DialogClose asChild>
          <Button disabled={submitting} variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button
          disabled={submitting || openInvoices.length === 0 || totalDraftMinor <= 0}
          isLoading={submitting}
          leadingIcon={Split}
          onClick={() => void handleSubmit()}
        >
          Apply allocation
        </Button>
      </DialogFooter>
    </>
  );
}

export function PaymentHistoryView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [unallocatedOnly, setUnallocatedOnly] = useState(false);
  const [allocatingPayment, setAllocatingPayment] = useState<Payment | null>(null);

  const trimmedQuery = search.trim();

  const paymentsQuery = useInfiniteQuery({
    queryKey: [
      "payments",
      activeBusinessId,
      { q: trimmedQuery, method: methodFilter, status: statusFilter, unallocatedOnly },
    ],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.payments.list(activeBusinessId, {
        q: trimmedQuery || undefined,
        method: methodFilter !== "all" ? (methodFilter as PaymentMethod) : undefined,
        status:
          statusFilter !== "all" ? (statusFilter as PaymentTransactionStatus) : undefined,
        unallocatedOnly: unallocatedOnly || undefined,
        limit: 50,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const paymentRecords = useMemo(() => {
    if (!paymentsQuery.data) return [];
    return paymentsQuery.data.pages.flatMap((page) => page.payments.map(toFrontendPayment));
  }, [paymentsQuery.data]);

  if (!isInitialized || (activeBusinessId && paymentsQuery.isPending && !paymentsQuery.data)) {
    return (
      <SkeletonGroup className="space-y-4" label="Loading payment history">
        <Skeleton className="h-14" />
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return <NoActiveBusinessCard />;
  }

  if (paymentsQuery.error) {
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void paymentsQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(
          paymentsQuery.error,
          "Could not load payment history."
        )}
        title="Unable to load payments"
      />
    );
  }

  const hasFilters =
    Boolean(trimmedQuery) ||
    methodFilter !== "all" ||
    statusFilter !== "all" ||
    unallocatedOnly;

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_11rem_11rem_auto]">
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              aria-label="Search payment history"
              className="pl-9"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search payment #, customer, reference…"
              type="search"
              value={search}
            />
          </div>
          <NativeSelect
            aria-label="Filter by payment method"
            onChange={(event) => setMethodFilter(event.target.value)}
            value={methodFilter}
          >
            <option value="all">All methods</option>
            <option value="cash">Cash</option>
            <option value="upi">UPI</option>
            <option value="card">Card</option>
            <option value="bank_transfer">Bank transfer</option>
            <option value="other">Other</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Filter by payment status"
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </NativeSelect>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border px-3 text-sm">
            <input
              checked={unallocatedOnly}
              className="accent-primary"
              onChange={(event) => setUnallocatedOnly(event.target.checked)}
              type="checkbox"
            />
            <span>Unallocated only</span>
          </label>
        </CardContent>
      </Card>

      {paymentRecords.length === 0 ? (
        <EmptyState
          action={
            hasFilters ? (
              <Button
                onClick={() => {
                  setSearch("");
                  setMethodFilter("all");
                  setStatusFilter("all");
                  setUnallocatedOnly(false);
                }}
                variant="outline"
              >
                Reset filters
              </Button>
            ) : (
              { label: "Record a payment", href: "/payments/record" }
            )
          }
          description={
            hasFilters
              ? "No recorded payments match the current search or filters."
              : "Payments recorded against invoices or as customer credit will appear here."
          }
          title={hasFilters ? "No matching payments" : "No payment history"}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-3.5">Payment</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Allocation</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Method</th>
                  <th className="px-4 py-3.5">Reference</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {paymentRecords.map((payment) => {
                  const allocations = payment.allocations ?? [];
                  const hasUnallocated =
                    payment.status === "completed" && (payment.unallocatedAmount ?? 0) > 0;

                  return (
                    <tr className="border-b border-border last:border-0" key={payment.id}>
                      <td className="px-4 py-4">
                        <p className="font-semibold">{payment.paymentNumber ?? payment.id}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          By {payment.recordedBy}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <Link
                          className="font-medium text-primary hover:underline"
                          href={`/customers/${payment.customerId}`}
                        >
                          {payment.customerName ?? "Customer"}
                        </Link>
                      </td>
                      <td className="px-4 py-4">
                        {allocations.length === 1 && allocations[0] ? (
                          <Link
                            className="font-medium text-primary hover:underline"
                            href={`/invoices/${allocations[0].invoiceId}`}
                          >
                            {allocations[0].invoiceNumber ?? "Invoice"}
                          </Link>
                        ) : allocations.length > 1 ? (
                          <span className="text-xs font-medium">
                            {allocations.length} invoices
                          </span>
                        ) : (
                          <Badge variant="warning">Unallocated</Badge>
                        )}
                        {hasUnallocated && allocations.length > 0 ? (
                          <p className="mt-1 text-xs text-warning">
                            ₹{(payment.unallocatedAmount ?? 0).toLocaleString("en-IN")} unallocated
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-4 text-right font-bold">
                        <CurrencyDisplay amount={payment.amount} />
                      </td>
                      <td className="px-4 py-4">{formatDateTime(payment.paymentDate)}</td>
                      <td className="px-4 py-4 capitalize">
                        {payment.method.replaceAll("_", " ")}
                      </td>
                      <td className="px-4 py-4 text-muted-foreground">
                        {payment.referenceNumber ?? "—"}
                      </td>
                      <td className="px-4 py-4">
                        <PaymentStatusBadge status={payment.status} />
                      </td>
                      <td className="px-4 py-4 text-right">
                        {hasUnallocated ? (
                          <Button
                            leadingIcon={Split}
                            onClick={() => setAllocatingPayment(payment)}
                            size="sm"
                            variant="outline"
                          >
                            Allocate
                          </Button>
                        ) : allocations.length === 1 && allocations[0] ? (
                          <Link
                            className={buttonStyles({ size: "sm", variant: "outline" })}
                            href={`/invoices/${allocations[0].invoiceId}`}
                          >
                            View invoice
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="grid gap-3 p-3 lg:hidden">
            {paymentRecords.map((payment) => {
              const allocations = payment.allocations ?? [];
              const hasUnallocated =
                payment.status === "completed" && (payment.unallocatedAmount ?? 0) > 0;
              return (
                <article
                  className="rounded-lg border border-border bg-background p-4"
                  key={payment.id}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold">{payment.paymentNumber ?? "Payment"}</p>
                      <Link
                        className="mt-1 block text-xs font-medium text-primary hover:underline"
                        href={`/customers/${payment.customerId}`}
                      >
                        {payment.customerName ?? "Customer"}
                      </Link>
                    </div>
                    <PaymentStatusBadge status={payment.status} />
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t border-border pt-3">
                    <CurrencyDisplay amount={payment.amount} className="text-lg font-bold" />
                    <span className="text-xs capitalize text-muted-foreground">
                      {payment.method.replaceAll("_", " ")} · {formatDate(payment.paymentDate)}
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                      {allocations.length === 1 && allocations[0]
                        ? allocations[0].invoiceNumber ?? "Invoice"
                        : allocations.length > 1
                          ? `${allocations.length} invoices`
                          : "Unallocated credit"}
                    </span>
                    {hasUnallocated ? (
                      <Button
                        leadingIcon={Split}
                        onClick={() => setAllocatingPayment(payment)}
                        size="sm"
                        variant="outline"
                      >
                        Allocate
                      </Button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </Card>
      )}

      {paymentsQuery.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            disabled={paymentsQuery.isFetchingNextPage}
            isLoading={paymentsQuery.isFetchingNextPage}
            onClick={() => void paymentsQuery.fetchNextPage()}
            variant="outline"
          >
            Load more payments
          </Button>
        </div>
      ) : null}

      <Dialog
        onOpenChange={(open) => {
          if (!open) setAllocatingPayment(null);
        }}
        open={Boolean(allocatingPayment)}
      >
        <DialogContent>
          {allocatingPayment ? (
            <AllocatePaymentDialogContent
              businessId={activeBusinessId}
              key={allocatingPayment.id}
              onClose={() => setAllocatingPayment(null)}
              payment={allocatingPayment}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function OutstandingPaymentsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const [referenceNowMs] = useState(() => Date.now());

  const invoicesQuery = useInfiniteQuery({
    queryKey: ["invoices", activeBusinessId],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.invoices.list(activeBusinessId, {
        limit: 100,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return raw.map((c) => toFrontendCustomer(c));
    },
  });

  const rows: OutstandingPaymentRow[] = useMemo(() => {
    if (!invoicesQuery.data) return [];
    const customerMap = new Map((customersQuery.data ?? []).map((c) => [c.id, c]));

    return invoicesQuery.data.pages
      .flatMap((page) => page.invoices.map(toFrontendInvoice))
      .filter(
        (invoice) =>
          invoice.status !== "draft" && invoice.status !== "cancelled" && invoice.balanceDue > 0
      )
      .map((invoice) => {
        const customer = customerMap.get(invoice.customerId);
        const dueMs = new Date(invoice.dueDate).getTime();
        const daysOverdue = Number.isFinite(dueMs)
          ? Math.max(0, Math.floor((referenceNowMs - dueMs) / 86_400_000))
          : 0;

        return {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoiceNumber,
          customerId: invoice.customerId,
          customerName: invoice.customerName ?? customer?.fullName ?? "Customer",
          mobile: customer?.mobile ?? "—",
          originalAmount: invoice.total,
          paidAmount: invoice.amountPaid,
          balance: invoice.balanceDue,
          dueDate: invoice.dueDate,
          daysOverdue,
          status: invoice.status,
        };
      })
      .sort((a, b) => b.daysOverdue - a.daysOverdue || b.balance - a.balance);
  }, [invoicesQuery.data, customersQuery.data, referenceNowMs]);

  const totalOutstanding = rows.reduce((sum, row) => sum + row.balance, 0);
  const overdueAmount = rows
    .filter((row) => row.daysOverdue > 0 || row.status === "overdue")
    .reduce((sum, row) => sum + row.balance, 0);

  if (!isInitialized || (activeBusinessId && invoicesQuery.isPending)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading outstanding balances">
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return <NoActiveBusinessCard />;
  }

  if (invoicesQuery.error) {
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
        description={formatPaymentApiErrorDescription(
          invoicesQuery.error,
          "Could not load outstanding invoices."
        )}
        title="Unable to load outstanding payments"
      />
    );
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={ReceiptIndianRupee}
          label="Total outstanding"
          tone="warning"
          value={`₹${totalOutstanding.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={AlertTriangle}
          label="Overdue amount"
          tone="danger"
          value={`₹${overdueAmount.toLocaleString("en-IN")}`}
        />
        <StatCard
          icon={Clock3}
          label="Invoices to follow up"
          tone="info"
          value={String(rows.length)}
        />
      </section>

      {rows.length === 0 ? (
        <EmptyState
          action={{ label: "View invoices", href: "/invoices" }}
          description="Issued invoices with unpaid balances will appear here for collection and reminders."
          title="No outstanding payments"
        />
      ) : (
        <OutstandingPaymentsList rows={rows} />
      )}

      {invoicesQuery.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            disabled={invoicesQuery.isFetchingNextPage}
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

export function RecordPaymentView({
  defaultCustomerId,
  defaultInvoiceId,
}: {
  defaultCustomerId?: string;
  defaultInvoiceId?: string;
}) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const raw = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return raw.map((c) => toFrontendCustomer(c));
    },
  });

  const openInvoicesQuery = useQuery({
    queryKey: ["invoices", activeBusinessId, "open-for-payment"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return fetchAllOpenInvoices(activeBusinessId);
    },
  });

  if (!isInitialized || (activeBusinessId && (customersQuery.isPending || openInvoicesQuery.isPending))) {
    return (
      <SkeletonGroup className="space-y-4" label="Loading payment form">
        <Skeleton className="h-96" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return <NoActiveBusinessCard />;
  }

  if (customersQuery.error || openInvoicesQuery.error) {
    const err = customersQuery.error ?? openInvoicesQuery.error;
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void customersQuery.refetch();
              void openInvoicesQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(err, "Could not load customers or invoices.")}
        title="Unable to prepare payment form"
      />
    );
  }

  const customers = customersQuery.data ?? [];
  const invoices = openInvoicesQuery.data ?? [];

  if (customers.length === 0) {
    return (
      <EmptyState
        action={{ label: "Add customer", href: "/customers/new" }}
        description="Add a customer before recording payments or advance credit."
        title="No customers found"
      />
    );
  }

  return (
    <PaymentForm
      customers={customers}
      defaultCustomerId={defaultCustomerId}
      defaultInvoiceId={defaultInvoiceId}
      invoices={invoices}
    />
  );
}

function NewReminderDialog({
  businessId,
  openInvoices,
  open,
  onOpenChange,
}: {
  businessId: string;
  openInvoices: Invoice[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [invoiceId, setInvoiceId] = useState(openInvoices[0]?.id ?? "");
  const [channel, setChannel] = useState<ReminderChannel>("whatsapp");
  const [mode, setMode] = useState<"send" | "schedule">("send");
  const [scheduledFor, setScheduledFor] = useState(defaultReminderDateTimeInput);
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const selectedInvoice = openInvoices.find((inv) => inv.id === invoiceId) ?? openInvoices[0];

  const handleSubmit = async () => {
    if (!selectedInvoice) {
      setErrorMsg("Select an open invoice.");
      return;
    }

    let scheduledIso: string | undefined;
    if (mode === "schedule") {
      const parsed = new Date(scheduledFor);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setErrorMsg("Choose a future date and time.");
        return;
      }
      scheduledIso = parsed.toISOString();
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiClient.paymentReminders.create(
        businessId,
        {
          invoiceId: selectedInvoice.id,
          channel,
          scheduledFor: scheduledIso,
          message: message.trim() || undefined,
        },
        { idempotencyKey }
      );
      await invalidatePaymentQueries(queryClient, businessId, {
        customerId: selectedInvoice.customerId,
        invoiceId: selectedInvoice.id,
      });
      toast({
        title: mode === "send" ? "Reminder queued" : "Reminder scheduled",
        description: `${selectedInvoice.invoiceNumber} reminder saved for ${selectedInvoice.customerName ?? "customer"}.`,
        variant: "success",
      });
      setMessage("");
      setIdempotencyKey(createIdempotencyKey());
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(
        formatPaymentApiErrorDescription(error, "Could not create payment reminder right now.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          if (nextOpen) {
            setIdempotencyKey(createIdempotencyKey());
            setErrorMsg(null);
            if (!invoiceId && openInvoices[0]) {
              setInvoiceId(openInvoices[0].id);
            }
          }
          onOpenChange(nextOpen);
        }
      }}
      open={open}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create payment reminder</DialogTitle>
          <DialogDescription>
            Choose an outstanding invoice to send or schedule a reminder.
          </DialogDescription>
        </DialogHeader>

        {openInvoices.length === 0 ? (
          <div className="rounded-md bg-muted p-4 text-sm text-muted-foreground">
            There are no issued invoices with remaining balance due.
          </div>
        ) : (
          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor="new-reminder-invoice" required>
                Invoice
              </FieldLabel>
              <NativeSelect
                id="new-reminder-invoice"
                onChange={(event) => {
                  setInvoiceId(event.target.value);
                  setIdempotencyKey(createIdempotencyKey());
                }}
                value={selectedInvoice?.id ?? ""}
              >
                {openInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} · {inv.customerName ?? "Customer"} · ₹
                    {inv.balanceDue.toLocaleString("en-IN")} due
                  </option>
                ))}
              </NativeSelect>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="new-reminder-channel">Channel</FieldLabel>
                <NativeSelect
                  id="new-reminder-channel"
                  onChange={(event) => {
                    setChannel(event.target.value as ReminderChannel);
                    setIdempotencyKey(createIdempotencyKey());
                  }}
                  value={channel}
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                  <option value="email">Email</option>
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor="new-reminder-timing">Timing</FieldLabel>
                <NativeSelect
                  id="new-reminder-timing"
                  onChange={(event) => {
                    setMode(event.target.value as "send" | "schedule");
                    setIdempotencyKey(createIdempotencyKey());
                  }}
                  value={mode}
                >
                  <option value="send">Send immediately</option>
                  <option value="schedule">Schedule for later</option>
                </NativeSelect>
              </Field>
            </div>

            {mode === "schedule" ? (
              <Field>
                <FieldLabel htmlFor="new-reminder-date">Send at</FieldLabel>
                <Input
                  id="new-reminder-date"
                  onChange={(event) => {
                    setScheduledFor(event.target.value);
                    setErrorMsg(null);
                    setIdempotencyKey(createIdempotencyKey());
                  }}
                  type="datetime-local"
                  value={scheduledFor}
                />
              </Field>
            ) : null}

            <Field>
              <FieldLabel htmlFor="new-reminder-message">Custom message (optional)</FieldLabel>
              <Textarea
                id="new-reminder-message"
                maxLength={1000}
                onChange={(event) => {
                  setMessage(event.target.value);
                  setIdempotencyKey(createIdempotencyKey());
                }}
                placeholder="Leave blank to use default invoice reminder text."
                rows={3}
                value={message}
              />
            </Field>
          </div>
        )}

        {errorMsg ? <FieldError>{errorMsg}</FieldError> : null}

        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={submitting} variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button
            disabled={submitting || openInvoices.length === 0}
            isLoading={submitting}
            leadingIcon={mode === "send" ? Send : CalendarClock}
            onClick={() => void handleSubmit()}
          >
            {mode === "send" ? "Confirm send" : "Confirm schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PaymentRemindersView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [createOpen, setCreateOpen] = useState(false);

  const remindersQuery = useInfiniteQuery({
    queryKey: [
      "payment-reminders",
      activeBusinessId,
      { status: statusFilter, channel: channelFilter },
    ],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return apiClient.paymentReminders.list(activeBusinessId, {
        status: statusFilter !== "all" ? (statusFilter as ReminderStatus) : undefined,
        channel: channelFilter !== "all" ? (channelFilter as ReminderChannel) : undefined,
        limit: 50,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const openInvoicesQuery = useQuery({
    queryKey: ["invoices", activeBusinessId, "open-for-reminders"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return fetchAllOpenInvoices(activeBusinessId);
    },
  });

  const reminders: ReminderView[] = useMemo(() => {
    if (!remindersQuery.data) return [];
    return remindersQuery.data.pages
      .flatMap((page) => page.reminders.map(toFrontendPaymentReminder))
      .map((reminder) => ({
        id: reminder.id,
        customerId: reminder.customerId,
        customerName: reminder.customerName ?? "Customer",
        mobile: reminder.customerMobile ?? "—",
        invoiceId: reminder.invoiceId,
        invoiceNumber: reminder.invoiceNumber ?? "Invoice",
        outstandingAmount: reminder.outstandingAmount,
        dueDate: reminder.dueDate,
        channel: reminder.channel,
        status: reminder.status,
        lastSentAt: reminder.lastSentAt,
        scheduledFor: reminder.scheduledFor,
        message: reminder.message,
      }));
  }, [remindersQuery.data]);

  const scheduledCount = reminders.filter((r) => r.status === "scheduled").length;
  const sentCount = reminders.filter(
    (r) => r.status === "sent" || r.status === "delivered"
  ).length;

  if (!isInitialized || (activeBusinessId && remindersQuery.isPending && !remindersQuery.data)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading payment reminders">
        <div className="grid gap-3 sm:grid-cols-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return <NoActiveBusinessCard />;
  }

  if (remindersQuery.error) {
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void remindersQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatPaymentApiErrorDescription(
          remindersQuery.error,
          "Could not load payment reminders."
        )}
        title="Unable to load reminders"
      />
    );
  }

  const openInvoices = openInvoicesQuery.data ?? [];
  const hasFilters = statusFilter !== "all" || channelFilter !== "all";

  return (
    <div className="space-y-6">
      <section className="grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={MessageCircle}
          label="All reminders"
          tone="primary"
          value={String(reminders.length)}
        />
        <StatCard
          icon={CalendarClock}
          label="Scheduled"
          tone="info"
          value={String(scheduledCount)}
        />
        <StatCard
          icon={CheckCircle2}
          label="Sent"
          tone="success"
          value={String(sentCount)}
        />
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3">
          <NativeSelect
            aria-label="Filter reminders by status"
            onChange={(event) => setStatusFilter(event.target.value)}
            value={statusFilter}
          >
            <option value="all">All statuses</option>
            <option value="scheduled">Scheduled</option>
            <option value="sent">Sent</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
            <option value="draft">Draft</option>
          </NativeSelect>
          <NativeSelect
            aria-label="Filter reminders by channel"
            onChange={(event) => setChannelFilter(event.target.value)}
            value={channelFilter}
          >
            <option value="all">All channels</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="sms">SMS</option>
            <option value="email">Email</option>
          </NativeSelect>
        </div>

        <Button
          disabled={openInvoices.length === 0}
          leadingIcon={Plus}
          onClick={() => setCreateOpen(true)}
        >
          New reminder
        </Button>
      </div>

      {reminders.length === 0 ? (
        <EmptyState
          action={
            hasFilters ? (
              <Button
                onClick={() => {
                  setStatusFilter("all");
                  setChannelFilter("all");
                }}
                variant="outline"
              >
                Reset filters
              </Button>
            ) : (
              { label: "View outstanding dues", href: "/payments/outstanding" }
            )
          }
          description={
            hasFilters
              ? "No reminders match the active status or channel filter."
              : "Send or schedule reminders from any outstanding invoice."
          }
          title={hasFilters ? "No matching reminders" : "No payment reminders yet"}
        />
      ) : (
        <ReminderManager reminders={reminders} />
      )}

      {remindersQuery.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            disabled={remindersQuery.isFetchingNextPage}
            isLoading={remindersQuery.isFetchingNextPage}
            onClick={() => void remindersQuery.fetchNextPage()}
            variant="outline"
          >
            Load more reminders
          </Button>
        </div>
      ) : null}

      <NewReminderDialog
        businessId={activeBusinessId}
        onOpenChange={setCreateOpen}
        open={createOpen}
        openInvoices={openInvoices}
      />
    </div>
  );
}
