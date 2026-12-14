import type { Metadata } from "next";

import { SubscriptionFailedView } from "@/components/subscription";

export const metadata: Metadata = { title: "Payment not completed" };

export default async function SubscriptionFailedPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; reason?: string }>;
}) {
  const params = await searchParams;
  return <SubscriptionFailedView planParam={params.plan} reason={params.reason} />;
}
