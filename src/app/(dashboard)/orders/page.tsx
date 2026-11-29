import { Plus } from "lucide-react";
import type { Metadata } from "next";

import { OrderExplorer } from "@/components/orders";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage() {
  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        actions={[{ label: "Create order", href: "/orders/new", icon: Plus }]}
        description="Track each customer order from draft through confirmation, processing and completion."
        eyebrow="Sales fulfilment"
        title="Orders"
      />
      <OrderExplorer />
    </div>
  );
}
