"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FilePlus2, MessageCircle, Pencil, Send, WalletCards } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";

import {
  createIdempotencyKey,
  formatPaymentApiErrorDescription,
  invalidatePaymentQueries,
} from "@/components/payments/payment-utils";
import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldError,
  FieldLabel,
  NativeSelect,
  Textarea,
} from "@/components/ui";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Invoice, ReminderChannel } from "@/types";

type CustomerActionsProps = {
  customerId: string;
  customerName: string;
  outstandingBalance: number;
  openInvoices?: Invoice[];
};

export function CustomerActions({
  customerId,
  customerName,
  outstandingBalance,
  openInvoices = [],
}: CustomerActionsProps) {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { toast } = useToast();
  const id = useId();

  const [open, setOpen] = useState(false);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState(openInvoices[0]?.id ?? "");
  const [channel, setChannel] = useState<ReminderChannel>("whatsapp");
  const [message, setMessage] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const targetInvoice =
    openInvoices.find((inv) => inv.id === selectedInvoiceId) ?? openInvoices[0];
  const canSendReminder = openInvoices.length > 0 && outstandingBalance > 0;

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    if (nextOpen) {
      setIdempotencyKey(createIdempotencyKey());
      setErrorMsg(null);
      if (!openInvoices.some((inv) => inv.id === selectedInvoiceId) && openInvoices[0]) {
        setSelectedInvoiceId(openInvoices[0].id);
      }
    }
    setOpen(nextOpen);
  };

  const sendReminder = async () => {
    if (!activeBusinessId) {
      setErrorMsg("No active business selected.");
      return;
    }
    if (!targetInvoice) {
      setErrorMsg("No outstanding invoice found to attach to this reminder.");
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      await apiClient.paymentReminders.create(
        activeBusinessId,
        {
          invoiceId: targetInvoice.id,
          channel,
          message: message.trim() || undefined,
        },
        { idempotencyKey }
      );
      await invalidatePaymentQueries(queryClient, activeBusinessId, {
        customerId,
        invoiceId: targetInvoice.id,
      });
      toast({
        title: "Reminder queued",
        description: `Queued ${channel} reminder for ${customerName} (${targetInvoice.invoiceNumber}).`,
        variant: "success",
      });
      setMessage("");
      setIdempotencyKey(createIdempotencyKey());
      setOpen(false);
    } catch (error) {
      setErrorMsg(
        formatPaymentApiErrorDescription(error, "Could not queue reminder right now.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild leadingIcon={Pencil} variant="outline">
        <Link href={`/customers/${customerId}/edit`}>Edit</Link>
      </Button>
      <Button asChild leadingIcon={FilePlus2}>
        <Link href={`/invoices/new?customerId=${customerId}`}>Create invoice</Link>
      </Button>
      <Button asChild leadingIcon={WalletCards} variant="secondary">
        <Link href={`/payments/record?customerId=${customerId}`}>Record payment</Link>
      </Button>
      <Button
        disabled={!canSendReminder}
        leadingIcon={MessageCircle}
        onClick={() => handleOpenChange(true)}
        type="button"
        variant="outline"
      >
        Send reminder
      </Button>
      <Dialog onOpenChange={handleOpenChange} open={open}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send payment reminder?</DialogTitle>
            <DialogDescription>
              Queue a follow-up reminder for {customerName} on an unpaid invoice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Field>
              <FieldLabel htmlFor={`${id}-invoice`} required>
                Invoice
              </FieldLabel>
              <NativeSelect
                id={`${id}-invoice`}
                onChange={(event) => {
                  setSelectedInvoiceId(event.target.value);
                  setIdempotencyKey(createIdempotencyKey());
                }}
                value={targetInvoice?.id ?? ""}
              >
                {openInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} · ₹{inv.balanceDue.toLocaleString("en-IN")} due
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-channel`}>Channel</FieldLabel>
              <NativeSelect
                id={`${id}-channel`}
                onChange={(event) => {
                  setChannel(event.target.value as ReminderChannel);
                  setIdempotencyKey(createIdempotencyKey());
                }}
                value={channel}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="sms">SMS</option>
                <option value="email">Email</option>
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-message`}>Custom message (optional)</FieldLabel>
              <Textarea
                id={`${id}-message`}
                maxLength={1000}
                onChange={(event) => {
                  setMessage(event.target.value);
                  setIdempotencyKey(createIdempotencyKey());
                }}
                placeholder={
                  targetInvoice
                    ? `Hi ${customerName}, a friendly reminder that ₹${targetInvoice.balanceDue.toLocaleString("en-IN")} is due for ${targetInvoice.invoiceNumber}.`
                    : "Optional reminder note"
                }
                rows={3}
                value={message}
              />
            </Field>
          </div>
          {errorMsg ? <FieldError>{errorMsg}</FieldError> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={submitting} type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button
              disabled={submitting || !targetInvoice}
              isLoading={submitting}
              leadingIcon={Send}
              onClick={() => void sendReminder()}
              type="button"
            >
              Confirm and send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
