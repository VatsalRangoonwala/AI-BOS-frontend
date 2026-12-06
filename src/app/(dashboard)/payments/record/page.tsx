import type { Metadata } from "next";

import { RecordPaymentView } from "@/components/payments";
import { Breadcrumbs, PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Record payment" };

type RecordPaymentPageProps = {
  searchParams: Promise<{ invoiceId?: string; customerId?: string }>;
};

export default async function RecordPaymentPage({ searchParams }: RecordPaymentPageProps) {
  const { invoiceId, customerId } = await searchParams;
  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Payments", href: "/payments" }, { label: "Record payment" }]} />
        <PageHeader
          description="Apply a full or partial payment to the correct customer invoice or save unallocated advance credit."
          eyebrow="Collections"
          title="Record payment"
        />
      </div>
      <RecordPaymentView defaultCustomerId={customerId} defaultInvoiceId={invoiceId} />
    </div>
  );
}
