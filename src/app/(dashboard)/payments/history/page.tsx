import { Plus, ReceiptIndianRupee } from "lucide-react";
import type { Metadata } from "next";

import { PaymentHistoryView } from "@/components/payments";
import { Breadcrumbs, PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Payment history" };

export default function PaymentHistoryPage() {
  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Payments", href: "/payments" }, { label: "History" }]} />
        <PageHeader
          actions={[
            {
              label: "Outstanding dues",
              href: "/payments/outstanding",
              icon: ReceiptIndianRupee,
              variant: "outline",
            },
            { label: "Record payment", href: "/payments/record", icon: Plus },
          ]}
          description="Search recorded payments by payment number, customer or reference, and allocate unallocated credit."
          eyebrow="Audit trail"
          title="Payment history"
        />
      </div>
      <PaymentHistoryView />
    </div>
  );
}
