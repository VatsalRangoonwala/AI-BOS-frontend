import type { Metadata } from "next";

import { NewOrderView } from "@/components/orders";
import { Breadcrumbs, PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Create order" };

export default function NewOrderPage() {
  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Orders", href: "/orders" }, { label: "Create order" }]} />
        <PageHeader
          description="Capture the customer request, check available stock and set the starting fulfilment status."
          eyebrow="Order builder"
          title="Create order"
        />
      </div>
      <NewOrderView />
    </div>
  );
}
