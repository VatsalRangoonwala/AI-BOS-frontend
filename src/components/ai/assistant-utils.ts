import type { QueryClient } from "@tanstack/react-query";
import { ApiError, paiseToRupees } from "@/lib/api-client";
import { formatPlanLimitMessage } from "@/lib/subscription-helpers";
import { formatINR } from "@/lib/utils";

export interface SuggestedPromptItem {
  label: string;
  prompt: string;
  mode: "read" | "write";
}

export const SUGGESTED_PROMPTS: SuggestedPromptItem[] = [
  {
    label: "Unpaid dues",
    prompt: "Who has not paid me yet?",
    mode: "read",
  },
  {
    label: "Low stock alert",
    prompt: "Which products are running low on stock?",
    mode: "read",
  },
  {
    label: "Sales summary",
    prompt: "Summarize my sales and collections for this month.",
    mode: "read",
  },
  {
    label: "Recent orders",
    prompt: "Show recent orders and any fulfillment bottlenecks.",
    mode: "read",
  },
  {
    label: "Send payment reminder",
    prompt: "Prepare a WhatsApp payment reminder for the highest overdue customer.",
    mode: "write",
  },
];

const TOOL_LABELS: Record<string, string> = {
  get_sales_summary: "Reading sales summary",
  get_outstanding_dues: "Checking overdue & unpaid invoices",
  get_inventory_status: "Checking stock balances",
  get_recent_orders: "Checking recent orders",
  search_customers: "Searching customers",
  get_customer_ledger: "Checking customer ledger",
  get_product_details: "Checking product details",
  create_order_draft: "Preparing order draft",
  create_invoice_draft: "Preparing invoice draft",
  adjust_stock_level: "Preparing stock adjustment preview",
  send_invoice_to_customer: "Preparing invoice delivery preview",
  send_payment_reminder: "Preparing payment reminder preview",
};

export function formatToolDisplayName(toolName: string): string {
  return TOOL_LABELS[toolName] ?? toolName.replace(/_/g, " ");
}

export function resolveSafeEntityHref(
  entityType?: string | null,
  entityId?: string | null
): { href: string; label: string } | null {
  if (!entityType) return null;

  switch (entityType) {
    case "invoice":
      return entityId
        ? { href: `/invoices/${encodeURIComponent(entityId)}`, label: "View invoice" }
        : { href: "/invoices", label: "View invoices" };
    case "order":
      return entityId
        ? { href: `/orders/${encodeURIComponent(entityId)}`, label: "View order" }
        : { href: "/orders", label: "View orders" };
    case "customer":
      return entityId
        ? { href: `/customers/${encodeURIComponent(entityId)}`, label: "View customer" }
        : { href: "/customers", label: "View customers" };
    case "product":
      return entityId
        ? { href: `/products/${encodeURIComponent(entityId)}`, label: "View product" }
        : { href: "/products", label: "View products" };
    case "payment":
      return { href: "/payments", label: "View payments" };
    case "payment_reminder":
      return { href: "/payment-reminders", label: "View payment reminders" };
    case "stock_movement":
    case "inventory":
      return { href: "/inventory", label: "View inventory" };
    default:
      return null;
  }
}

export function formatAssistantErrorMessage(error: unknown, fallback = "Something went wrong."): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "assistant_quota_exceeded":
      case "plan_limit_exceeded":
      case "plan_upgrade_required":
        return formatPlanLimitMessage(error);
      case "rate_limited":
        return "You are sending messages too quickly. Wait a few seconds and try again.";
      case "version_conflict":
        return "The underlying business record changed after this preview was created. Ask the assistant to generate a fresh preview.";
      case "confirmation_expired":
        return "This action preview expired after 15 minutes. Request a new preview before confirming.";
      case "confirmation_already_handled":
        return "This action was already confirmed.";
      case "confirmation_cancelled":
        return "This action was cancelled.";
      case "confirmation_forbidden":
        return "Only the user who requested this action can confirm or cancel it.";
      case "assistant_provider_unconfigured":
        return "AI provider credentials are not configured on the backend service.";
      case "assistant_provider_unavailable":
      case "assistant_timeout":
        return "The AI service took too long or is temporarily unavailable. Please retry.";
      case "stream_aborted":
        return "Response generation was cancelled.";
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

export function formatAssistantMinorAmount(minorUnits: number, currency = "INR"): string {
  const major = paiseToRupees(minorUnits);
  if (!currency || currency.toUpperCase() === "INR") {
    return formatINR(major);
  }
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return formatINR(major);
  }
}

export async function invalidateDomainQueriesAfterAction(
  queryClient: QueryClient,
  businessId: string,
  conversationId?: string | null,
  entityType?: string | null,
  entityId?: string | null
): Promise<void> {
  const tasks: Promise<void>[] = [
    queryClient.invalidateQueries({ queryKey: ["assistant-conversations", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["assistant-usage", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["dashboard", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["analytics", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["notifications", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["invoices", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["orders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["payments", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["payment-reminders", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["products", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["inventory", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customers", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer", businessId] }),
    queryClient.invalidateQueries({ queryKey: ["customer-ledger", businessId] }),
  ];

  if (conversationId) {
    tasks.push(
      queryClient.invalidateQueries({
        queryKey: ["assistant-conversation", businessId, conversationId],
      })
    );
  }

  if (entityType && entityId) {
    if (entityType === "invoice") {
      tasks.push(queryClient.invalidateQueries({ queryKey: ["invoice", businessId, entityId] }));
    } else if (entityType === "order") {
      tasks.push(queryClient.invalidateQueries({ queryKey: ["order", businessId, entityId] }));
    } else if (entityType === "customer") {
      tasks.push(queryClient.invalidateQueries({ queryKey: ["customer", businessId, entityId] }));
      tasks.push(
        queryClient.invalidateQueries({ queryKey: ["customer-ledger", businessId, entityId] })
      );
    } else if (entityType === "product") {
      tasks.push(queryClient.invalidateQueries({ queryKey: ["product", businessId, entityId] }));
    }
  }

  await Promise.all(tasks);
}
