import type { Metadata } from "next";

import { NewInvoiceView } from "@/components/invoices";

export const metadata: Metadata = { title: "Create invoice" };

type NewInvoicePageProps = {
  searchParams: Promise<{ orderId?: string; customerId?: string }>;
};

export default async function NewInvoicePage({ searchParams }: NewInvoicePageProps) {
  const { orderId, customerId } = await searchParams;
  return <NewInvoiceView customerId={customerId} orderId={orderId} />;
}
