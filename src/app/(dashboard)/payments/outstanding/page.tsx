import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { OutstandingPaymentsView } from "@/components/payments";
import { Breadcrumbs, PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Outstanding payments" };

export default function OutstandingPaymentsPage() {
  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Payments", href: "/payments" }, { label: "Outstanding" }]} />
        <PageHeader
          actions={[{ label: "Record payment", href: "/payments/record", icon: Plus }]}
          description="Follow unpaid and partially paid balances, then record payment or send a confirmed reminder."
          eyebrow="Collections"
          title="Outstanding payments"
        />
      </div>
      <OutstandingPaymentsView />
    </div>
  );
}
