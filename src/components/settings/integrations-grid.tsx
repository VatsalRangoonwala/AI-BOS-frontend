"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Barcode,
  Cloud,
  CreditCard,
  Mail,
  MessageCircle,
  MessageSquareText,
  Printer,
} from "lucide-react";
import Link from "next/link";

import { useSubscriptionSummaryQuery } from "@/components/subscription/use-subscription";
import { Badge, buttonStyles } from "@/components/ui";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";

export function IntegrationsGrid() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const summaryQuery = useSubscriptionSummaryQuery();

  const prefsQuery = useQuery({
    queryKey: ["notification-preferences", activeBusinessId],
    queryFn: () => apiClient.notificationPreferences.get(activeBusinessId!),
    enabled: Boolean(activeBusinessId),
    staleTime: 60_000,
  });

  const prefs = prefsQuery.data;
  const summary = summaryQuery.data;

  const whatsappEnabled = Boolean(prefs?.whatsappEnabled && prefs?.whatsappOptedIn);
  const whatsappAllowed = summary?.entitlements.whatsappEnabled ?? true;
  const razorpayStatus =
    summary?.subscription?.provider === "razorpay" &&
    summary.subscription.status === "active"
      ? "Connected"
      : summary?.pendingCheckout
        ? "Pending checkout"
        : "Available";

  const cards = [
    {
      id: "whatsapp",
      name: "WhatsApp Business",
      description: "Send invoice links and payment follow-ups with explicit opt-in tracking.",
      icon: MessageCircle,
      status: !whatsappAllowed
        ? "Upgrade required"
        : whatsappEnabled
          ? "Connected"
          : "Not enabled",
      variant: (!whatsappAllowed
        ? "warning"
        : whatsappEnabled
          ? "success"
          : "outline") as "success" | "warning" | "outline" | "neutral",
      href: whatsappAllowed ? "/settings/notifications" : "/subscription/plans",
      cta: whatsappAllowed ? "Configure in Notifications" : "Upgrade plan",
    },
    {
      id: "razorpay",
      name: "Razorpay billing",
      description: "Recurring workspace plan subscriptions and webhook-verified activation.",
      icon: CreditCard,
      status: razorpayStatus,
      variant: (razorpayStatus === "Connected"
        ? "success"
        : razorpayStatus === "Pending checkout"
          ? "warning"
          : "outline") as "success" | "warning" | "outline" | "neutral",
      href: "/subscription",
      cta: "Manage billing",
    },
    {
      id: "email",
      name: "Email delivery",
      description: "Deliver issued invoices and workspace alerts via backend mailer.",
      icon: Mail,
      status: prefs?.emailEnabled === false ? "Paused" : "Connected",
      variant: (prefs?.emailEnabled === false ? "outline" : "success") as
        | "success"
        | "warning"
        | "outline"
        | "neutral",
      href: "/settings/notifications",
      cta: "Notification preferences",
    },
    {
      id: "sms",
      name: "SMS gateway",
      description: "Send automated SMS payment reminders via configured backend HTTP SMS gateway.",
      icon: MessageSquareText,
      status: prefs?.smsEnabled ? "Enabled" : "Not enabled",
      variant: (prefs?.smsEnabled ? "success" : "outline") as
        | "success"
        | "warning"
        | "outline"
        | "neutral",
      href: "/settings/notifications",
      cta: "Configure in Notifications",
    },
    {
      id: "barcode",
      name: "Barcode & SKU lookup",
      description: "Search inventory items by SKU or barcode on product and invoice screens.",
      icon: Barcode,
      status: "Built-in",
      variant: "outline" as const,
      href: "/products",
      cta: "Open product catalogue",
    },
    {
      id: "printer",
      name: "Receipt printer",
      description: "Print compact GST receipts via connected POS thermal hardware.",
      icon: Printer,
      status: "Coming soon",
      variant: "neutral" as const,
      href: null,
      cta: null,
    },
    {
      id: "cloud",
      name: "Cloud storage export",
      description: "Automated external archive sync for PDF invoices and audit exports.",
      icon: Cloud,
      status: "Coming soon",
      variant: "neutral" as const,
      href: null,
      cta: null,
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {cards.map((item) => (
        <article key={item.id} className="rounded-xl border border-border p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-primary-soft text-primary">
              <item.icon className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">{item.name}</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.description}</p>
            </div>
            <Badge variant={item.variant}>{item.status}</Badge>
          </div>
          <div className="mt-5 border-t border-border pt-4">
            {item.href && item.cta ? (
              <Link href={item.href} className={buttonStyles({ variant: "outline", size: "sm" })}>
                {item.cta}
                <ArrowRight className="size-4" />
              </Link>
            ) : (
              <p className="text-xs text-muted-foreground">
                This hardware/cloud integration is planned for a future release.
              </p>
            )}
          </div>
        </article>
      ))}
    </div>
  );
}
