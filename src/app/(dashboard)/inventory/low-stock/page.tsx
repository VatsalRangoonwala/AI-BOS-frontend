import type { Metadata } from "next";

import { LowStockPageView } from "@/components/inventory";

export const metadata: Metadata = { title: "Low-stock alerts" };

export default function LowStockPage() {
  return <LowStockPageView />;
}
