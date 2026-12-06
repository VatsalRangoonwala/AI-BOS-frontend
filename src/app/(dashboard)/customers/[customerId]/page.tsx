import type { Metadata } from "next";

import { CustomerDetailView } from "@/components/customers";

type CustomerPageProps = { params: Promise<{ customerId: string }> };

export const metadata: Metadata = { title: "Customer profile" };

export default async function CustomerPage({ params }: CustomerPageProps) {
  const { customerId } = await params;
  return (
    <div className="app-page-enter">
      <CustomerDetailView customerId={customerId} />
    </div>
  );
}
