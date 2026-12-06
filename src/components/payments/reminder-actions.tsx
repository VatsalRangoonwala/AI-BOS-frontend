"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Send } from "lucide-react";
import { useId, useState } from "react";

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
  Input,
  NativeSelect,
  Textarea,
  type ButtonSize,
  type ButtonVariant,
} from "@/components/ui";
import { apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { ReminderChannel } from "@/types";
import {
  createIdempotencyKey,
  formatPaymentApiErrorDescription,
  invalidatePaymentQueries,
} from "./payment-utils";

function formatLocalDateTimeInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function defaultScheduledForInput(): string {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  return formatLocalDateTimeInput(tomorrow);
}

export type ReminderActionProps = {
  invoiceId: string;
  customerId?: string;
  customerName: string;
  invoiceNumber: string;
  amount: number;
  mode?: "send" | "schedule";
  defaultChannel?: ReminderChannel;
  size?: ButtonSize;
  variant?: ButtonVariant;
  onCreated?: () => void;
};

export function ReminderAction({
  invoiceId,
  customerId,
  customerName,
  invoiceNumber,
  amount,
  mode = "send",
  defaultChannel = "whatsapp",
  size = "sm",
  variant = "outline",
  onCreated,
}: ReminderActionProps) {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { toast } = useToast();
  const id = useId();

  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<ReminderChannel>(defaultChannel);
  const [scheduledFor, setScheduledFor] = useState(defaultScheduledForInput);
  const [customMessage, setCustomMessage] = useState("");
  const [dateError, setDateError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const Icon = mode === "send" ? Send : CalendarClock;
  const defaultPreview = `Hi ${customerName}, a friendly reminder that ₹${amount.toLocaleString("en-IN")} is due for ${invoiceNumber}. Please ignore if already paid.`;

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting) return;
    if (nextOpen) {
      setIdempotencyKey(createIdempotencyKey());
      setDateError(null);
      if (mode === "schedule") {
        const currentParsed = new Date(scheduledFor);
        if (Number.isNaN(currentParsed.getTime()) || currentParsed.getTime() <= Date.now()) {
          setScheduledFor(defaultScheduledForInput());
        }
      }
    }
    setOpen(nextOpen);
  };

  const handleSubmit = async () => {
    if (!activeBusinessId) {
      toast({
        title: "No active business selected",
        description: "Select a business before sending a reminder.",
        variant: "error",
      });
      return;
    }

    let scheduledIso: string | undefined;
    if (mode === "schedule") {
      const parsed = new Date(scheduledFor);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        setDateError("Choose a date and time in the future.");
        return;
      }
      scheduledIso = parsed.toISOString();
    }

    setDateError(null);
    setSubmitting(true);
    try {
      await apiClient.paymentReminders.create(
        activeBusinessId,
        {
          invoiceId,
          channel,
          scheduledFor: scheduledIso,
          message: customMessage.trim() || undefined,
        },
        { idempotencyKey }
      );

      await invalidatePaymentQueries(queryClient, activeBusinessId, {
        customerId,
        invoiceId,
      });

      toast({
        title: mode === "send" ? "Reminder queued" : "Reminder scheduled",
        description:
          mode === "send"
            ? `${invoiceNumber} reminder was queued via ${channel}.`
            : `${invoiceNumber} is scheduled for ${scheduledFor.replace("T", " ")} via ${channel}.`,
        variant: "success",
      });

      setCustomMessage("");
      setIdempotencyKey(createIdempotencyKey());
      setOpen(false);
      onCreated?.();
    } catch (error) {
      toast({
        title: mode === "send" ? "Could not send reminder" : "Could not schedule reminder",
        description: formatPaymentApiErrorDescription(
          error,
          "Please verify invoice status and try again."
        ),
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        leadingIcon={Icon}
        onClick={() => handleOpenChange(true)}
        size={size}
        variant={variant}
      >
        {mode === "send" ? "Send reminder" : "Schedule"}
      </Button>
      <Dialog onOpenChange={handleOpenChange} open={open}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mode === "send" ? "Send payment reminder now?" : "Schedule payment reminder"}
            </DialogTitle>
            <DialogDescription>
              {customerName} has ₹{amount.toLocaleString("en-IN")} outstanding on {invoiceNumber}.
              Confirm before queueing.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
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
            {mode === "schedule" ? (
              <Field>
                <FieldLabel htmlFor={`${id}-date`}>Send at</FieldLabel>
                <Input
                  id={`${id}-date`}
                  invalid={Boolean(dateError)}
                  min={formatLocalDateTimeInput(new Date())}
                  onChange={(event) => {
                    setScheduledFor(event.target.value);
                    setDateError(null);
                    setIdempotencyKey(createIdempotencyKey());
                  }}
                  type="datetime-local"
                  value={scheduledFor}
                />
                {dateError ? <FieldError>{dateError}</FieldError> : null}
              </Field>
            ) : null}
          </div>
          <Field>
            <FieldLabel htmlFor={`${id}-message`}>Message (optional)</FieldLabel>
            <Textarea
              id={`${id}-message`}
              maxLength={1000}
              onChange={(event) => {
                setCustomMessage(event.target.value);
                setIdempotencyKey(createIdempotencyKey());
              }}
              placeholder={defaultPreview}
              rows={3}
              value={customMessage}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={submitting} variant="outline">
                Go back
              </Button>
            </DialogClose>
            <Button
              disabled={submitting}
              isLoading={submitting}
              leadingIcon={Icon}
              onClick={() => void handleSubmit()}
            >
              {mode === "send" ? "Confirm send" : "Confirm schedule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
