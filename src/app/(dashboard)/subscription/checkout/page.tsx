import type { Metadata } from "next";

import { CheckoutView } from "@/components/subscription";

export const metadata: Metadata = { title: "Secure checkout" };

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string }>;
}) {
  const params = await searchParams;
  return <CheckoutView planParam={params.plan} />;
}
