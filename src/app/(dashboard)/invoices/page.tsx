import { FilePlus2 } from "lucide-react";
import type { Metadata } from "next";

import { InvoiceExplorer } from "@/components/invoices";
import { PageHeader } from "@/components/shared";

export const metadata: Metadata = { title: "Invoices" };

export default function InvoicesPage() {
  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        actions={[{ label: "Create invoice", href: "/invoices/new", icon: FilePlus2 }]}
        description="Create professional invoices, follow delivery and keep every payment balance aligned."
        eyebrow="Sales and billing"
        title="Invoices"
      />
      <InvoiceExplorer />
    </div>
  );
}
