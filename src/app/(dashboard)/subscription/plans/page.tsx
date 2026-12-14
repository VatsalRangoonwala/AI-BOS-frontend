import type { Metadata } from "next";

import { Breadcrumbs, PageHeader } from "@/components/shared";
import { PlanSelector } from "@/components/subscription";

export const metadata: Metadata = { title: "Subscription plans" };

export default function SubscriptionPlansPage() {
  return (
    <div className="app-page-enter space-y-7">
      <div>
        <Breadcrumbs
          items={[
            { label: "Subscription", href: "/subscription" },
            { label: "Plans" },
          ]}
        />
        <PageHeader
          eyebrow="Simple pricing"
          title="Choose the right plan"
          description="Upgrade or manage your business plan as your shop grows. Your existing customers, invoices, and inventory stay intact on every tier."
        />
      </div>
      <PlanSelector />
    </div>
  );
}
