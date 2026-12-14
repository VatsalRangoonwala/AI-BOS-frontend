import type { Metadata } from "next";

import { SubscriptionOverviewView } from "@/components/subscription";

export const metadata: Metadata = { title: "Subscription" };

export default function SubscriptionPage() {
  return <SubscriptionOverviewView />;
}
