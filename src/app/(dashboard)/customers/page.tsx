import { UserPlus } from "lucide-react";
import type { Metadata } from "next";

import { CustomerExplorer } from "@/components/customers";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <div className="app-page-enter space-y-6 lg:space-y-8">
      <PageHeader
        actions={[{ label: "Add customer", href: "/customers/new", icon: UserPlus }]}
        description="Keep balances, purchases and conversations connected to each customer."
        eyebrow="Customer management"
        title="Customers"
      />
      <CustomerExplorer />
    </div>
  );
}
