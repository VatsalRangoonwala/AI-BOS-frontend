import type { QueryClient } from "@tanstack/react-query";
import {
  ApiError,
  apiClient,
  toFrontendInvoice,
  type BackendInvoice,
  type BackendPayment,
} from "@/lib/api-client";
import { formatPlanLimitMessage } from "@/lib/subscription-helpers";
import type { Invoice } from "@/types";

export { createIdempotencyKey, fetchAllCustomers } from "@/components/orders/order-utils";

export function formatPaymentApiErrorDescription(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "allocation_exceeds_invoice":
        return "Allocation amount exceeds the invoice's remaining balance due.";
      case "allocation_exceeds_payment":
        return "Allocation total exceeds the payment's unallocated credit.";
      case "duplicate_allocation":
        return "Each invoice can only be included once per allocation request.";
      case "invalid_payment_state":
        return error.message || "Only completed payments can be allocated to invoices.";
      case "invalid_invoice_state":
        return error.message || "Only issued, partially paid, or overdue invoices with balance due qualify.";
      case "invalid_reminder_state":
        return error.message || "This reminder can no longer be modified in its current status.";
      case "customer_not_found":
        return "Selected customer was not found or has been archived.";
      case "invoice_not_found":
        return "Selected invoice was not found in this business.";
      case "version_conflict":
        return "This record was updated by another session. We refreshed the latest state—please review and retry.";
      case "idempotency_conflict":
        return "This submission conflicted with an earlier request. Please review the latest payment state.";
      case "plan_limit_exceeded":
      case "plan_upgrade_required":
        return formatPlanLimitMessage(error);
      default:
        return error.requestId && error.status >= 500
          ? `${error.message} (Ref: ${error.requestId})`
          : error.message || fallback;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function fetchAllInvoices(
  fetcher: (cursor?: string) => Promise<{ invoices: BackendInvoice[]; nextCursor?: string | null }>
): Promise<BackendInvoice[]> {
  const all: BackendInvoice[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await fetcher(cursor);
    all.push(...res.invoices);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return all;
}

export async function fetchAllPayments(
  fetcher: (cursor?: string) => Promise<{ payments: BackendPayment[]; nextCursor?: string | null }>
): Promise<BackendPayment[]> {
  const all: BackendPayment[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await fetcher(cursor);
    all.push(...res.payments);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return all;
}

export async function fetchAllOpenInvoices(
  businessId: string,
  customerId?: string
): Promise<Invoice[]> {
  const raw = await fetchAllInvoices((cursor) =>
    apiClient.invoices.list(businessId, {
      customerId,
      limit: 100,
      cursor,
    })
  );
  return raw
    .map(toFrontendInvoice)
    .filter(
      (invoice) =>
        invoice.status !== "draft" &&
        invoice.status !== "cancelled" &&
        invoice.balanceDue > 0
    );
}

export interface PaymentInvalidationScope {
  customerId?: string;
  invoiceId?: string;
  invoiceIds?: string[];
  orderId?: string;
  paymentId?: string;
}

export async function invalidatePaymentQueries(
  queryClient: QueryClient,
  businessId: string,
  scope?: PaymentInvalidationScope
): Promise<void> {
  const tasks: Promise<void>[] = [
    queryClient.invalidateQueries({ queryKey: ["payments", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["payment-reminders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["invoices", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["orders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customers", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer-ledger", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["analytics", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["notifications", businessId] }),
  ];

  if (scope?.paymentId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["payment", businessId, scope.paymentId] }));
  }

  const invoiceIds = new Set<string>();
  if (scope?.invoiceId) invoiceIds.add(scope.invoiceId);
  for (const id of scope?.invoiceIds ?? []) {
    if (id) invoiceIds.add(id);
  }
  for (const invoiceId of invoiceIds) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["invoice", businessId, invoiceId] }));
  }

  if (scope?.orderId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["order", businessId, scope.orderId] }));
  }

  if (scope?.customerId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["customer", businessId, scope.customerId] }));
    tasks.push(
      queryClient.invalidateQueries({ queryKey: ["customer-ledger", businessId, scope.customerId] })
    );
  }

  await Promise.all(tasks);
}
