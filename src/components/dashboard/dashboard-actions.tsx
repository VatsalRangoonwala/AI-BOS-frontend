"use client";

import Link from "next/link";

import { ReminderAction } from "@/components/payments/reminder-actions";
import { Button } from "@/components/ui";
import type { ReminderChannel } from "@/types";

export function AIInsightActions({
  overdueCount = 0,
  stockAlertCount = 0,
}: {
  overdueCount?: number;
  stockAlertCount?: number;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {stockAlertCount > 0 ? (
        <Button asChild size="sm">
          <Link href="/inventory">Review stock alerts ({stockAlertCount})</Link>
        </Button>
      ) : (
        <Button asChild size="sm">
          <Link href="/analytics">Open analytics</Link>
        </Button>
      )}
      <Button asChild size="sm" variant="outline">
        <Link href="/payments">
          {overdueCount > 0
            ? `Manage overdue dues (${overdueCount})`
            : "Payment reminders"}
        </Link>
      </Button>
    </div>
  );
}

export function ReminderButton({
  invoiceId,
  customerId,
  customer,
  invoiceNumber,
  amount,
  defaultChannel = "email",
}: {
  invoiceId: string;
  customerId?: string;
  customer: string;
  invoiceNumber: string;
  amount: number;
  defaultChannel?: ReminderChannel;
}) {
  return (
    <ReminderAction
      invoiceId={invoiceId}
      customerId={customerId}
      customerName={customer}
      invoiceNumber={invoiceNumber}
      amount={amount}
      defaultChannel={defaultChannel}
    />
  );
}
