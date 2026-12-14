import type { Metadata } from "next";

import { SubscriptionSuccessView } from "@/components/subscription";

export const metadata: Metadata = { title: "Upgrade status" };

export default async function SubscriptionSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const params = await searchParams;
  return <SubscriptionSuccessView expectedPlanKey={params.plan} />;
}
