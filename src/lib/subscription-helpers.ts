import {
  ApiError,
  paiseToRupees,
  type BackendSubscriptionStatus,
  type Plan,
  type SubscriptionSummary,
} from "@/lib/api-client";
import { formatINR } from "@/lib/utils";

export interface RazorpayCheckoutOptions {
  key: string;
  subscription_id: string;
  name: string;
  description: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: {
    color?: string;
  };
  handler?: (response: {
    razorpay_payment_id?: string;
    razorpay_subscription_id?: string;
    razorpay_signature?: string;
  }) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
  on?: (event: string, callback: (payload: unknown) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

export const ALIGNED_DEFAULT_PLANS: Plan[] = [
  {
    id: "plan-free",
    planKey: "free",
    name: "Free",
    description: "Essentials for a new or solo business getting organized.",
    billingInterval: "none",
    priceMinor: 0,
    currency: "INR",
    provider: "system",
    providerPlanId: null,
    entitlements: {
      monthlyInvoicesLimit: 25,
      monthlyAiActionsLimit: 25,
      maxTeamMembers: 2,
      monthlyWhatsappLimit: 5,
      whatsappEnabled: true,
      aiReportsEnabled: false,
      advancedAnalyticsEnabled: false,
      teamManagementEnabled: false,
    },
    isActive: true,
  },
  {
    id: "plan-pro",
    planKey: "pro",
    name: "Pro",
    description: "Unlimited invoicing and practical AI workflows for growing shops.",
    billingInterval: "month",
    priceMinor: 49_900,
    currency: "INR",
    provider: "razorpay",
    providerPlanId: null,
    entitlements: {
      monthlyInvoicesLimit: -1,
      monthlyAiActionsLimit: 200,
      maxTeamMembers: 5,
      monthlyWhatsappLimit: 100,
      whatsappEnabled: true,
      aiReportsEnabled: true,
      advancedAnalyticsEnabled: false,
      teamManagementEnabled: false,
    },
    isActive: true,
  },
  {
    id: "plan-premium",
    planKey: "premium",
    name: "Premium",
    description: "High-volume AI, unlimited team members, and full automation.",
    billingInterval: "month",
    priceMinor: 149_900,
    currency: "INR",
    provider: "razorpay",
    providerPlanId: null,
    entitlements: {
      monthlyInvoicesLimit: -1,
      monthlyAiActionsLimit: 1000,
      maxTeamMembers: -1,
      monthlyWhatsappLimit: -1,
      whatsappEnabled: true,
      aiReportsEnabled: true,
      advancedAnalyticsEnabled: true,
      teamManagementEnabled: true,
    },
    isActive: true,
  },
];

const PLAN_RANK: Record<string, number> = {
  free: 0,
  pro: 1,
  premium: 2,
};

export function planRank(planKey?: string | null): number {
  return PLAN_RANK[(planKey ?? "free").toLowerCase()] ?? 0;
}

export function nextUpgradePlanKey(effectivePlanKey?: string | null): "pro" | "premium" | null {
  const rank = planRank(effectivePlanKey);
  if (rank < 1) return "pro";
  if (rank < 2) return "premium";
  return null;
}

export function isLocalStubCheckout(keyId?: string | null): boolean {
  return !keyId || keyId === "rzp_test_local";
}

export function formatPlanMonthlyPrice(priceMinor: number): string {
  return formatINR(paiseToRupees(priceMinor));
}

export function subscriptionPlanFeatures(plan: Plan): string[] {
  const e = plan.entitlements;
  const items: string[] = [
    e.monthlyInvoicesLimit < 0
      ? "Unlimited issued invoices"
      : `${e.monthlyInvoicesLimit} invoices / month`,
    e.monthlyAiActionsLimit < 0
      ? "Unlimited AI actions"
      : `${e.monthlyAiActionsLimit} AI actions / month`,
    e.maxTeamMembers < 0
      ? "Unlimited team members"
      : `Up to ${e.maxTeamMembers} team member${e.maxTeamMembers === 1 ? "" : "s"}`,
  ];

  if (e.whatsappEnabled) {
    items.push(
      e.monthlyWhatsappLimit < 0
        ? "Unlimited WhatsApp notifications"
        : `${e.monthlyWhatsappLimit} WhatsApp notifications / month`
    );
  } else {
    items.push("Email & shareable invoice links");
  }

  if (e.aiReportsEnabled) {
    items.push("AI business insights & reports");
  }
  if (e.advancedAnalyticsEnabled) {
    items.push("Advanced sales & cohort analytics");
  }
  if (e.teamManagementEnabled) {
    items.push("Team role & staff management");
  }

  return items;
}

export function subscriptionStatusBadgeVariant(
  status?: BackendSubscriptionStatus | string | null
): "success" | "warning" | "danger" | "info" | "neutral" {
  switch (status) {
    case "active":
      return "success";
    case "authenticated":
    case "pending":
    case "created":
      return "warning";
    case "halted":
    case "expired":
      return "danger";
    case "cancelled":
    case "completed":
      return "neutral";
    default:
      return "info";
  }
}

export function formatSubscriptionStatusLabel(
  status?: BackendSubscriptionStatus | string | null
): string {
  switch (status) {
    case "active":
      return "Active";
    case "created":
      return "Awaiting checkout";
    case "authenticated":
      return "Authenticated";
    case "pending":
      return "Renewal pending";
    case "halted":
      return "Payment halted";
    case "cancelled":
      return "Cancelled";
    case "completed":
      return "Completed";
    case "expired":
      return "Expired";
    default:
      return "Active";
  }
}

export function planBadgeLabel(summary?: SubscriptionSummary | null): string {
  return summary?.plan?.name ?? "Free";
}

export function isPlanLimitError(error: unknown): error is ApiError {
  return (
    error instanceof ApiError &&
    (error.code === "plan_limit_exceeded" ||
      error.code === "plan_upgrade_required" ||
      error.code === "assistant_quota_exceeded")
  );
}

export function formatPlanLimitMessage(error: ApiError): string {
  const consumed = error.details?.consumed;
  const limit = error.details?.limit;
  const feature = error.details?.feature;

  if (
    typeof consumed === "number" &&
    typeof limit === "number" &&
    limit >= 0 &&
    typeof feature === "string"
  ) {
    const label = feature.replace(/_/g, " ");
    return `${error.message} (${consumed}/${limit} ${label} used). Upgrade your plan to continue.`;
  }
  if (typeof error.details?.planKey === "string") {
    return `${error.message} (Current plan: ${error.details.planKey}).`;
  }
  return error.message || "Your current plan limit has been reached. Upgrade to continue.";
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout can only run in a browser."));
  }
  if (window.Razorpay) {
    return Promise.resolve();
  }
  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => {
        razorpayScriptPromise = null;
        reject(new Error("Failed to load Razorpay Checkout script."));
      }, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error("Could not load Razorpay Checkout. Check network or CSP settings."));
    };
    document.head.appendChild(script);
  });

  return razorpayScriptPromise;
}
