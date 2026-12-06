"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Ban, CalendarClock, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { ReminderAction } from "@/components/payments/reminder-actions";
import { useToast } from "@/components/providers/toast-provider";
import { Button, Card, CurrencyDisplay, StatusBadge } from "@/components/ui";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { ReminderChannel, ReminderStatus } from "@/types";
import {
  createIdempotencyKey,
  formatPaymentApiErrorDescription,
  invalidatePaymentQueries,
} from "./payment-utils";

export type ReminderView = {
  id: string;
  customerId: string;
  customerName: string;
  mobile: string;
  invoiceId: string;
  invoiceNumber: string;
  outstandingAmount: number;
  dueDate: string;
  channel: ReminderChannel;
  status: ReminderStatus;
  lastSentAt: string | null;
  scheduledFor: string | null;
  message: string;
};

const reminderTone: Record<string, "neutral" | "success" | "warning" | "danger" | "info"> = {
  sent: "success",
  delivered: "success",
  scheduled: "info",
  failed: "danger",
  draft: "neutral",
  cancelled: "neutral",
};

function formatStatusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function ReminderManager({ reminders }: { reminders: ReminderView[] }) {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { toast } = useToast();
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const handleCancel = async (reminder: ReminderView) => {
    if (!activeBusinessId) {
      toast({
        title: "No active business selected",
        description: "Select a business before modifying reminders.",
        variant: "error",
      });
      return;
    }

    setCancellingId(reminder.id);
    try {
      await apiClient.paymentReminders.cancel(activeBusinessId, reminder.id, {
        idempotencyKey: createIdempotencyKey(),
      });
      await invalidatePaymentQueries(queryClient, activeBusinessId, {
        customerId: reminder.customerId,
        invoiceId: reminder.invoiceId,
      });
      toast({
        title: "Reminder cancelled",
        description: `Cancelled scheduled reminder for ${reminder.invoiceNumber}.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Could not cancel reminder",
        description: formatPaymentApiErrorDescription(
          error,
          "Unable to cancel this reminder right now."
        ),
        variant: "error",
      });
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <Card className="overflow-hidden">
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full min-w-[1040px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="px-4 py-3.5">Customer</th>
              <th className="px-4 py-3.5">Invoice</th>
              <th className="px-4 py-3.5 text-right">Outstanding</th>
              <th className="px-4 py-3.5">Due</th>
              <th className="px-4 py-3.5">Channel</th>
              <th className="px-4 py-3.5">Last / scheduled</th>
              <th className="px-4 py-3.5">Status</th>
              <th className="px-4 py-3.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {reminders.map((reminder) => {
              const canCancel =
                reminder.status === "scheduled" || reminder.status === "draft";
              const canResend =
                reminder.status !== "cancelled" && reminder.outstandingAmount > 0;

              return (
                <tr className="border-b border-border last:border-0" key={reminder.id}>
                  <td className="px-4 py-4">
                    <Link
                      className="font-semibold text-primary hover:underline"
                      href={`/customers/${reminder.customerId}`}
                    >
                      {reminder.customerName}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">{reminder.mobile}</p>
                  </td>
                  <td className="px-4 py-4 font-medium">
                    <Link
                      className="text-primary hover:underline"
                      href={`/invoices/${reminder.invoiceId}`}
                    >
                      {reminder.invoiceNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-4 text-right font-bold">
                    <CurrencyDisplay amount={reminder.outstandingAmount} />
                  </td>
                  <td className="px-4 py-4">{formatDate(reminder.dueDate)}</td>
                  <td className="px-4 py-4 capitalize">{reminder.channel}</td>
                  <td className="px-4 py-4 text-xs text-muted-foreground">
                    {reminder.lastSentAt
                      ? `Sent ${formatDateTime(reminder.lastSentAt)}`
                      : reminder.scheduledFor
                        ? `Scheduled ${formatDateTime(reminder.scheduledFor)}`
                        : "Not sent"}
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge
                      label={formatStatusLabel(reminder.status)}
                      tone={reminderTone[reminder.status] ?? "neutral"}
                    />
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex justify-end gap-2">
                      {canCancel ? (
                        <Button
                          disabled={cancellingId === reminder.id}
                          isLoading={cancellingId === reminder.id}
                          leadingIcon={Ban}
                          onClick={() => void handleCancel(reminder)}
                          size="sm"
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      ) : null}
                      {canResend ? (
                        <>
                          <ReminderAction
                            amount={reminder.outstandingAmount}
                            customerId={reminder.customerId}
                            customerName={reminder.customerName}
                            defaultChannel={reminder.channel}
                            invoiceId={reminder.invoiceId}
                            invoiceNumber={reminder.invoiceNumber}
                          />
                          <ReminderAction
                            amount={reminder.outstandingAmount}
                            customerId={reminder.customerId}
                            customerName={reminder.customerName}
                            defaultChannel={reminder.channel}
                            invoiceId={reminder.invoiceId}
                            invoiceNumber={reminder.invoiceNumber}
                            mode="schedule"
                          />
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="grid gap-3 p-3 lg:hidden">
        {reminders.map((reminder) => {
          const canCancel =
            reminder.status === "scheduled" || reminder.status === "draft";
          const canResend =
            reminder.status !== "cancelled" && reminder.outstandingAmount > 0;

          return (
            <article className="rounded-lg border border-border bg-background p-4" key={reminder.id}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-info-soft text-info">
                  {reminder.channel === "whatsapp" ? (
                    <MessageCircle className="size-5" />
                  ) : (
                    <CalendarClock className="size-5" />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    className="font-semibold text-primary hover:underline"
                    href={`/customers/${reminder.customerId}`}
                  >
                    {reminder.customerName}
                  </Link>
                  <p className="mt-1 text-xs text-muted-foreground">
                    <Link className="hover:underline" href={`/invoices/${reminder.invoiceId}`}>
                      {reminder.invoiceNumber}
                    </Link>{" "}
                    · {reminder.channel}
                  </p>
                </div>
                <StatusBadge
                  label={formatStatusLabel(reminder.status)}
                  tone={reminderTone[reminder.status] ?? "neutral"}
                />
              </div>
              <div className="mt-4 rounded-md bg-muted p-3 text-sm leading-6 text-muted-foreground">
                {reminder.message}
              </div>
              <div className="mt-4 flex items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Outstanding</p>
                  <CurrencyDisplay amount={reminder.outstandingAmount} className="mt-1 font-bold" />
                </div>
                <p className="text-right text-xs text-muted-foreground">
                  Due {formatDate(reminder.dueDate)}
                </p>
              </div>
              {canCancel || canResend ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {canCancel ? (
                    <Button
                      disabled={cancellingId === reminder.id}
                      isLoading={cancellingId === reminder.id}
                      leadingIcon={Ban}
                      onClick={() => void handleCancel(reminder)}
                      size="sm"
                      variant="outline"
                    >
                      Cancel
                    </Button>
                  ) : null}
                  {canResend ? (
                    <>
                      <ReminderAction
                        amount={reminder.outstandingAmount}
                        customerId={reminder.customerId}
                        customerName={reminder.customerName}
                        defaultChannel={reminder.channel}
                        invoiceId={reminder.invoiceId}
                        invoiceNumber={reminder.invoiceNumber}
                      />
                      <ReminderAction
                        amount={reminder.outstandingAmount}
                        customerId={reminder.customerId}
                        customerName={reminder.customerName}
                        defaultChannel={reminder.channel}
                        invoiceId={reminder.invoiceId}
                        invoiceNumber={reminder.invoiceNumber}
                        mode="schedule"
                      />
                    </>
                  ) : null}
                </div>
              ) : null}
            </article>
          );
        })}
      </div>
    </Card>
  );
}
