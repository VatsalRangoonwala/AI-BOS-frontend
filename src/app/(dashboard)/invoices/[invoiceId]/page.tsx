import type { Metadata } from "next";

import { InvoiceDetailView } from "@/components/invoices";

export const metadata: Metadata = { title: "Invoice details" };

type InvoiceDetailPageProps = { params: Promise<{ invoiceId: string }> };

export default async function InvoiceDetailPage({ params }: InvoiceDetailPageProps) {
  const { invoiceId } = await params;
  return <InvoiceDetailView invoiceId={invoiceId} />;
}
