"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, Info, WalletCards } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";

import { CustomerSelector } from "@/components/invoices";
import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  Textarea,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  rupeesToPaise,
  type BackendPayment,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Invoice } from "@/types";
import {
  createIdempotencyKey,
  formatPaymentApiErrorDescription,
  invalidatePaymentQueries,
} from "./payment-utils";

const UNALLOCATED_OPTION = "__unallocated__";

function todayDateInput(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const paymentSchema = z
  .object({
    customerId: z.string().min(1, "Select a customer"),
    invoiceId: z.string().min(1, "Select an invoice or unallocated credit"),
    amount: z
      .number({ message: "Enter a valid payment amount" })
      .finite("Enter a valid payment amount")
      .positive("Enter an amount greater than zero"),
    paymentDate: z.string().min(1, "Choose a payment date"),
    method: z.enum(["cash", "upi", "card", "bank_transfer", "other"]),
    referenceNumber: z.string().trim().max(80, "Keep the reference under 80 characters"),
    notes: z.string().trim().max(500, "Keep notes under 500 characters"),
  })
  .superRefine((values, context) => {
    if (values.method !== "cash" && values.referenceNumber.length < 3) {
      context.addIssue({
        code: "custom",
        path: ["referenceNumber"],
        message: "Add a reference for non-cash payments",
      });
    }
    if (rupeesToPaise(values.amount) <= 0) {
      context.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Amount must be at least ₹0.01",
      });
    }
  });

type PaymentFormValues = z.infer<typeof paymentSchema>;

export type PaymentFormProps = {
  customers: readonly Customer[];
  invoices: readonly Invoice[];
  defaultCustomerId?: string;
  defaultInvoiceId?: string;
  onSuccess?: (payment: BackendPayment) => void;
};

export function PaymentForm({
  customers,
  invoices,
  defaultCustomerId,
  defaultInvoiceId,
  onSuccess,
}: PaymentFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const { toast } = useToast();

  const initialInvoice = invoices.find(
    (invoice) =>
      invoice.id === defaultInvoiceId &&
      invoice.status !== "draft" &&
      invoice.status !== "cancelled" &&
      invoice.balanceDue > 0
  );
  const initialCustomerId = initialInvoice?.customerId ?? defaultCustomerId ?? "";
  const initialRelatedInvoices = invoices.filter(
    (invoice) =>
      invoice.customerId === initialCustomerId &&
      invoice.status !== "draft" &&
      invoice.status !== "cancelled" &&
      invoice.balanceDue > 0
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<PaymentFormValues | null>(null);
  const [submissionIdempotencyKey, setSubmissionIdempotencyKey] = useState(() =>
    createIdempotencyKey()
  );
  const [saving, setSaving] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    formState: { errors },
  } = useForm<PaymentFormValues>({
    resolver: zodResolver(paymentSchema),
    defaultValues: {
      customerId: initialCustomerId,
      invoiceId:
        initialInvoice?.id ??
        (initialCustomerId && initialRelatedInvoices.length === 0 ? UNALLOCATED_OPTION : ""),
      amount: initialInvoice?.balanceDue ?? 0,
      paymentDate: todayDateInput(),
      method: "upi",
      referenceNumber: "",
      notes: "",
    },
  });

  const customerId = useWatch({ control, name: "customerId" });
  const invoiceId = useWatch({ control, name: "invoiceId" });
  const rawAmount = useWatch({ control, name: "amount" });
  const amount = typeof rawAmount === "number" && Number.isFinite(rawAmount) ? rawAmount : 0;

  const relatedInvoices = invoices.filter(
    (invoice) =>
      invoice.customerId === customerId &&
      invoice.status !== "draft" &&
      invoice.status !== "cancelled" &&
      invoice.balanceDue > 0
  );
  const selectedInvoice =
    invoiceId !== UNALLOCATED_OPTION
      ? invoices.find((invoice) => invoice.id === invoiceId)
      : undefined;
  const selectedCustomer = customers.find((customer) => customer.id === customerId);
  const isUnallocated = invoiceId === UNALLOCATED_OPTION;

  const reviewPayment = (values: PaymentFormValues) => {
    if (values.invoiceId !== UNALLOCATED_OPTION) {
      const invoice = invoices.find((candidate) => candidate.id === values.invoiceId);
      if (!invoice || invoice.customerId !== values.customerId) {
        setError("invoiceId", { message: "Choose an invoice belonging to this customer" });
        return;
      }
      if (rupeesToPaise(values.amount) > rupeesToPaise(invoice.balanceDue)) {
        setError("amount", {
          message: `Amount cannot exceed ₹${invoice.balanceDue.toLocaleString("en-IN")}`,
        });
        return;
      }
    }
    setSubmissionIdempotencyKey(createIdempotencyKey());
    setPendingPayment(values);
    setConfirmOpen(true);
  };

  const mapServerFieldErrors = (fieldErrors: Record<string, string>) => {
    const map: Record<string, keyof PaymentFormValues> = {
      customerId: "customerId",
      invoiceId: "invoiceId",
      amountMinor: "amount",
      receivedAt: "paymentDate",
      method: "method",
      reference: "referenceNumber",
      notes: "notes",
    };
    for (const [serverField, msg] of Object.entries(fieldErrors)) {
      const formField = map[serverField];
      if (formField) {
        setError(formField, { message: msg });
      }
    }
  };

  const confirmPayment = async () => {
    if (!pendingPayment) return;
    if (!activeBusinessId) {
      toast({
        title: "No active business selected",
        description: "Select a business before recording a payment.",
        variant: "error",
      });
      return;
    }

    const pendingUnallocated = pendingPayment.invoiceId === UNALLOCATED_OPTION;
    const invoice = !pendingUnallocated
      ? invoices.find((candidate) => candidate.id === pendingPayment.invoiceId)
      : undefined;

    setSaving(true);
    try {
      const created = await apiClient.payments.create(
        activeBusinessId,
        {
          customerId: pendingPayment.customerId,
          invoiceId: pendingUnallocated ? undefined : pendingPayment.invoiceId,
          amountMinor: rupeesToPaise(pendingPayment.amount),
          method: pendingPayment.method,
          receivedAt: pendingPayment.paymentDate,
          reference: pendingPayment.referenceNumber.trim() || undefined,
          notes: pendingPayment.notes.trim() || undefined,
        },
        { idempotencyKey: submissionIdempotencyKey }
      );

      await invalidatePaymentQueries(queryClient, activeBusinessId, {
        customerId: created.customerId,
        invoiceId: pendingUnallocated ? undefined : pendingPayment.invoiceId,
        orderId: invoice?.orderId,
        paymentId: created.id,
      });

      toast({
        title: `Payment ${created.paymentNumber} recorded`,
        description: pendingUnallocated
          ? `₹${pendingPayment.amount.toLocaleString("en-IN")} was saved as unallocated customer credit.`
          : `₹${pendingPayment.amount.toLocaleString("en-IN")} was applied to ${invoice?.invoiceNumber ?? "the invoice"}.`,
        variant: "success",
      });

      setConfirmOpen(false);
      setPendingPayment(null);
      setSubmissionIdempotencyKey(createIdempotencyKey());
      reset({
        customerId: "",
        invoiceId: "",
        amount: 0,
        paymentDate: todayDateInput(),
        method: pendingPayment.method,
        referenceNumber: "",
        notes: "",
      });

      if (onSuccess) {
        onSuccess(created);
      } else if (!pendingUnallocated && defaultInvoiceId) {
        router.push(`/invoices/${pendingPayment.invoiceId}`);
      } else {
        router.push("/payments/history");
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 422 && error.fieldErrors) {
        mapServerFieldErrors(error.fieldErrors);
        setConfirmOpen(false);
      }
      toast({
        title: "Payment was not recorded",
        description: formatPaymentApiErrorDescription(
          error,
          "Could not save payment right now. Check the details and try again."
        ),
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <form
        className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]"
        noValidate
        onSubmit={handleSubmit(reviewPayment)}
      >
        <Card>
          <CardHeader>
            <CardTitle>Payment details</CardTitle>
            <p className="text-sm text-muted-foreground">
              Apply a full or partial payment to an invoice, or record unallocated advance credit.
            </p>
          </CardHeader>
          <CardContent className="grid gap-5 md:grid-cols-2">
            <Controller
              control={control}
              name="customerId"
              render={({ field }) => (
                <CustomerSelector
                  customers={customers}
                  error={errors.customerId?.message}
                  name={field.name}
                  onBlur={field.onBlur}
                  onValueChange={(nextCustomerId) => {
                    field.onChange(nextCustomerId);
                    const hasOpen = invoices.some(
                      (inv) =>
                        inv.customerId === nextCustomerId &&
                        inv.status !== "draft" &&
                        inv.status !== "cancelled" &&
                        inv.balanceDue > 0
                    );
                    setValue("invoiceId", hasOpen ? "" : UNALLOCATED_OPTION, {
                      shouldValidate: true,
                    });
                    setValue("amount", 0);
                  }}
                  required
                  value={field.value}
                />
              )}
            />

            <Controller
              control={control}
              name="invoiceId"
              render={({ field }) => (
                <Field>
                  <FieldLabel htmlFor="payment-invoice" required>
                    Allocation target
                  </FieldLabel>
                  <NativeSelect
                    id="payment-invoice"
                    invalid={Boolean(errors.invoiceId)}
                    name={field.name}
                    onBlur={field.onBlur}
                    onChange={(event) => {
                      field.onChange(event);
                      if (event.target.value === UNALLOCATED_OPTION) {
                        return;
                      }
                      const invoice = invoices.find(
                        (candidate) => candidate.id === event.target.value
                      );
                      setValue("amount", invoice?.balanceDue ?? 0, { shouldValidate: true });
                    }}
                    value={field.value}
                  >
                    <option value="">Select an invoice or advance credit</option>
                    <option value={UNALLOCATED_OPTION}>
                      Unallocated advance / customer credit
                    </option>
                    {relatedInvoices.map((invoice) => (
                      <option key={invoice.id} value={invoice.id}>
                        {invoice.invoiceNumber} · ₹{invoice.balanceDue.toLocaleString("en-IN")} due
                      </option>
                    ))}
                  </NativeSelect>
                  {!customerId ? (
                    <FieldDescription>Select a customer first.</FieldDescription>
                  ) : relatedInvoices.length === 0 ? (
                    <FieldDescription>
                      No open invoices for this customer—save as unallocated credit and allocate later.
                    </FieldDescription>
                  ) : null}
                  {errors.invoiceId ? <FieldError>{errors.invoiceId.message}</FieldError> : null}
                </Field>
              )}
            />

            <Field>
              <FieldLabel htmlFor="payment-amount" required>
                Amount received
              </FieldLabel>
              <Input
                id="payment-amount"
                inputMode="decimal"
                invalid={Boolean(errors.amount)}
                min={0.01}
                step="0.01"
                type="number"
                {...register("amount", { valueAsNumber: true })}
              />
              {selectedInvoice ? (
                <FieldDescription>
                  Up to ₹{selectedInvoice.balanceDue.toLocaleString("en-IN")} can be applied to this
                  invoice.
                </FieldDescription>
              ) : isUnallocated ? (
                <FieldDescription>
                  Saved as unallocated customer credit that can be applied to future invoices.
                </FieldDescription>
              ) : null}
              {errors.amount ? <FieldError>{errors.amount.message}</FieldError> : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="payment-date" required>
                Payment date
              </FieldLabel>
              <Input
                id="payment-date"
                invalid={Boolean(errors.paymentDate)}
                type="date"
                {...register("paymentDate")}
              />
              {errors.paymentDate ? <FieldError>{errors.paymentDate.message}</FieldError> : null}
            </Field>

            <Field>
              <FieldLabel htmlFor="payment-method" required>
                Payment method
              </FieldLabel>
              <NativeSelect id="payment-method" {...register("method")}>
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="card">Card</option>
                <option value="bank_transfer">Bank transfer</option>
                <option value="other">Other</option>
              </NativeSelect>
            </Field>

            <Field>
              <FieldLabel htmlFor="payment-reference">Reference number</FieldLabel>
              <Input
                id="payment-reference"
                invalid={Boolean(errors.referenceNumber)}
                placeholder="UPI, receipt or bank reference"
                {...register("referenceNumber")}
              />
              <FieldDescription>Required for non-cash payments.</FieldDescription>
              {errors.referenceNumber ? (
                <FieldError>{errors.referenceNumber.message}</FieldError>
              ) : null}
            </Field>

            <Field className="md:col-span-2">
              <FieldLabel htmlFor="payment-notes">Notes</FieldLabel>
              <Textarea
                id="payment-notes"
                invalid={Boolean(errors.notes)}
                placeholder="Optional internal note"
                rows={3}
                {...register("notes")}
              />
              {errors.notes ? <FieldError>{errors.notes.message}</FieldError> : null}
            </Field>
          </CardContent>
        </Card>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Payment summary</CardTitle>
            </CardHeader>
            <CardContent>
              {selectedInvoice ? (
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Customer</dt>
                    <dd className="mt-1 font-semibold">{selectedCustomer?.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Invoice</dt>
                    <dd className="mt-1 font-semibold">{selectedInvoice.invoiceNumber}</dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-3">
                    <dt className="text-muted-foreground">Outstanding</dt>
                    <dd>
                      <CurrencyDisplay amount={selectedInvoice.balanceDue} />
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-muted-foreground">Receiving now</dt>
                    <dd className="font-semibold text-success">
                      <CurrencyDisplay amount={amount} />
                    </dd>
                  </div>
                  <div className="flex justify-between rounded-md bg-muted px-3 py-2 font-semibold">
                    <dt>Remaining</dt>
                    <dd>
                      <CurrencyDisplay amount={Math.max(0, selectedInvoice.balanceDue - amount)} />
                    </dd>
                  </div>
                </dl>
              ) : isUnallocated && selectedCustomer ? (
                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Customer</dt>
                    <dd className="mt-1 font-semibold">{selectedCustomer.fullName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Allocation</dt>
                    <dd className="mt-1 font-semibold">Unallocated advance credit</dd>
                  </div>
                  <div className="flex justify-between border-t border-border pt-3">
                    <dt className="text-muted-foreground">Credit recorded</dt>
                    <dd className="font-semibold text-success">
                      <CurrencyDisplay amount={amount} />
                    </dd>
                  </div>
                </dl>
              ) : (
                <div className="py-6 text-center text-sm text-muted-foreground">
                  Select a customer and allocation target to preview balances.
                </div>
              )}
            </CardContent>
          </Card>

          <div className="flex gap-2 rounded-lg border border-info/20 bg-info-soft p-4 text-sm text-info">
            <Info className="mt-0.5 size-4 shrink-0" />
            <p>
              Recorded payments update invoice balances and the customer ledger immediately.
            </p>
          </div>

          <Button block leadingIcon={WalletCards} type="submit">
            Review payment
          </Button>
        </aside>
      </form>

      <Dialog
        onOpenChange={(nextOpen) => {
          if (!saving) setConfirmOpen(nextOpen);
        }}
        open={confirmOpen}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm payment</DialogTitle>
            <DialogDescription>
              Review this financial action carefully before recording it.
            </DialogDescription>
          </DialogHeader>
          {pendingPayment ? (
            <div className="rounded-lg border border-border bg-muted/50 p-4">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-full bg-success-soft text-success">
                  <CheckCircle2 className="size-5" />
                </span>
                <div>
                  <p className="font-semibold">{selectedCustomer?.fullName}</p>
                  <p className="text-sm text-muted-foreground">
                    {pendingPayment.invoiceId === UNALLOCATED_OPTION
                      ? "Unallocated advance credit"
                      : selectedInvoice?.invoiceNumber}
                  </p>
                </div>
                <CurrencyDisplay amount={pendingPayment.amount} className="ml-auto text-lg font-bold" />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                Method: {pendingPayment.method.replaceAll("_", " ")} · Date:{" "}
                {pendingPayment.paymentDate}
                {pendingPayment.referenceNumber ? ` · Ref: ${pendingPayment.referenceNumber}` : ""}
              </p>
            </div>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={saving} variant="outline">
                Go back
              </Button>
            </DialogClose>
            <Button
              disabled={saving}
              isLoading={saving}
              leadingIcon={WalletCards}
              onClick={() => void confirmPayment()}
            >
              Record payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
