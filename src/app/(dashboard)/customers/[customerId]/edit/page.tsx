import type { Metadata } from "next";

import { EditCustomerView } from "@/components/customers";

type EditCustomerPageProps = { params: Promise<{ customerId: string }> };

export const metadata: Metadata = { title: "Edit customer" };

export default async function EditCustomerPage({ params }: EditCustomerPageProps) {
  const { customerId } = await params;
  return (
    <div className="app-page-enter mx-auto max-w-5xl space-y-6">
      <EditCustomerView customerId={customerId} />
    </div>
  );
}
