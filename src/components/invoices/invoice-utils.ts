import type { QueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api-client";
import { formatPlanLimitMessage } from "@/lib/subscription-helpers";

export {
  createIdempotencyKey,
  fetchAllCustomers,
  fetchAllProducts,
} from "@/components/orders/order-utils";

export function formatInvoiceApiErrorDescription(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "insufficient_stock":
        return "Available stock is insufficient to issue this invoice. Review quantities or replenish stock and try again.";
      case "version_conflict":
        return "This invoice was modified concurrently. We refreshed the latest state—please review and try again.";
      case "invalid_invoice_state":
        return error.message || "This invoice cannot be edited or transitioned in its current status.";
      case "invoice_has_payments":
        return "Invoices with recorded payments cannot be voided directly.";
      case "order_already_invoiced":
        return "An active invoice already exists for this order.";
      case "order_cancelled":
        return "Cancelled orders cannot be invoiced.";
      case "order_customer_mismatch":
        return "The invoice customer must match the linked order customer.";
      case "idempotency_conflict":
        return "This submission conflicted with an earlier request. Please review the current invoice state.";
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

export async function invalidateInvoiceQueries(
  queryClient: QueryClient,
  businessId: string,
  invoiceId?: string,
  orderId?: string
): Promise<void> {
  const tasks: Promise<void>[] = [
    queryClient.invalidateQueries({ queryKey: ["invoices", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["payments", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["payment-reminders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["products", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["inventory", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customers", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer-ledger", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["orders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["analytics", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["notifications", businessId] }),
  ];
  if (invoiceId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["invoice", businessId, invoiceId] }));
  }
  if (orderId) {
    tasks.push(queryClient.invalidateQueries({ queryKey: ["order", businessId, orderId] }));
  }
  await Promise.all(tasks);
}
