import type { Metadata } from "next";

import { EditOrderView } from "@/components/orders";

type EditOrderPageProps = { params: Promise<{ orderId: string }> };

export const metadata: Metadata = { title: "Edit order" };

export default async function EditOrderPage({ params }: EditOrderPageProps) {
  const { orderId } = await params;
  return <EditOrderView orderId={orderId} />;
}
