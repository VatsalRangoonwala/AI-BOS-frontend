import { History, Plus } from "lucide-react";
import type { Metadata } from "next";

import { PaymentsOverviewView } from "@/components/payments";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Payments" };

export default function PaymentsPage() {
  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        actions={[
          { label: "Payment history", href: "/payments/history", icon: History, variant: "outline" },
          { label: "Record payment", href: "/payments/record", icon: Plus },
        ]}
        description="See money collected, invoices still due and the payment methods customers use."
        eyebrow="Collections"
        title="Payments"
      />
      <PaymentsOverviewView />
    </div>
  );
}
