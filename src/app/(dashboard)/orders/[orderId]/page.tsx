import type { Metadata } from "next";

import { OrderDetailView } from "@/components/orders";

type OrderDetailPageProps = { params: Promise<{ orderId: string }> };

export const metadata: Metadata = { title: "Order details" };

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { orderId } = await params;
  return <OrderDetailView orderId={orderId} />;
}
