import { ReceiptIndianRupee } from "lucide-react";
import type { Metadata } from "next";

import { PaymentRemindersView } from "@/components/payments";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Payment reminders" };

export default function PaymentRemindersPage() {
  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        actions={[
          {
            label: "Outstanding balances",
            href: "/payments/outstanding",
            icon: ReceiptIndianRupee,
            variant: "outline",
          },
        ]}
        description="Review, send, schedule and cancel payment follow-ups across WhatsApp, SMS and email."
        eyebrow="Collections"
        title="Payment reminders"
      />
      <PaymentRemindersView />
    </div>
  );
}
