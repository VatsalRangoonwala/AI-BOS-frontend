import type { Metadata } from "next";

import { EditInvoiceView } from "@/components/invoices";

export const metadata: Metadata = { title: "Edit invoice" };

type EditInvoicePageProps = { params: Promise<{ invoiceId: string }> };

export default async function EditInvoicePage({ params }: EditInvoicePageProps) {
  const { invoiceId } = await params;
  return <EditInvoiceView invoiceId={invoiceId} />;
}
