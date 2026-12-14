import type { Metadata } from "next";

import { InventoryDashboardView } from "@/components/inventory";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return <InventoryDashboardView />;
}
