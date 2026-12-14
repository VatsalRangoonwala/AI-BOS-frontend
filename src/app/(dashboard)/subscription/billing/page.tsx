import type { Metadata } from "next";

import { BillingHistoryView } from "@/components/subscription";

export const metadata: Metadata = { title: "Billing history" };

export default function BillingPage() {
  return <BillingHistoryView />;
}
