"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  FileCheck2,
  Info,
  Mail,
  Save,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type BaseSyntheticEvent } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { CustomerSelector } from "@/components/invoices/customer-selector";
import {
  getLineTotal,
  LineItemsEditor,
  type EditableLineItem,
} from "@/components/invoices/line-items-editor";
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
  paiseToRupees,
  percentToBasisPoints,
  rupeesToPaise,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Invoice, Order, Product } from "@/types";
import {
  createIdempotencyKey,
  formatInvoiceApiErrorDescription,
  invalidateInvoiceQueries,
} from "./invoice-utils";

const lineItemSchema = z.object({
  id: z.string(),
  productId: z.string().min(1, "Choose a product"),
  quantity: z.number().int().min(1, "Quantity must be at least 1"),
  unitPrice: z.number().min(0, "Price cannot be negative"),
  discount: z.number().min(0, "Discount cannot be negative"),
});

const invoiceBuilderSchema = z
  .object({
    customerId: z.string().min(1, "Select a customer"),
    invoiceDate: z.string().min(1, "Choose an invoice date"),
    dueDate: z.string().min(1, "Choose a due date"),
    reference: z.string().trim().max(80, "Keep the reference under 80 characters"),
    notes: z.string().trim().max(500, "Keep notes under 500 characters"),
    items: z.array(lineItemSchema).min(1, "Add at least one product"),
    discount: z.number().min(0, "Discount cannot be negative"),
    taxRate: z.number().min(0).max(100, "Tax rate cannot exceed 100%"),
  })
  .superRefine((values, context) => {
    if (values.dueDate < values.invoiceDate) {
      context.addIssue({
        code: "custom",
        path: ["dueDate"],
        message: "Due date must be on or after the invoice date",
      });
    }
  });

export type InvoiceBuilderValues = z.infer<typeof invoiceBuilderSchema>;
type SaveIntent = "draft" | "issue" | "send";

export type InvoiceBuilderProps = {
  customers: readonly Customer[];
  products: readonly Product[];
  initialInvoice?: Invoice;
  initialCustomerId?: string;
  sourceOrder?: Order;
};

function defaultDatePair(): { invoiceDate: string; dueDate: string } {
  const now = new Date();
  const due = new Date(now.getTime() + 7 * 86_400_000);
  return {
    invoiceDate: now.toISOString().slice(0, 10),
    dueDate: due.toISOString().slice(0, 10),
  };
}

function defaultItems(products: readonly Product[]): EditableLineItem[] {
  const product =
    products.find((candidate) => (candidate.availableStock ?? candidate.currentStock) > 0) ??
    products[0];
  return product
    ? [
        {
          id: "line-initial",
          productId: product.id,
          quantity: 1,
          unitPrice: product.sellingPrice,
          discount: 0,
        },
      ]
    : [];
}

function getDefaults(
  products: readonly Product[],
  initialInvoice?: Invoice,
  sourceOrder?: Order,
  initialCustomerId?: string
): InvoiceBuilderValues {
  if (initialInvoice) {
    return {
      customerId: initialInvoice.customerId,
      invoiceDate: initialInvoice.invoiceDate.slice(0, 10),
      dueDate: initialInvoice.dueDate.slice(0, 10),
      reference: initialInvoice.reference ?? "",
      notes: initialInvoice.notes ?? "",
      items: initialInvoice.items.map((item) => ({
        id: item.id,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
      })),
      discount: initialInvoice.discount,
      taxRate: initialInvoice.taxRate,
    };
  }

  const dates = defaultDatePair();

  if (sourceOrder) {
    return {
      customerId: sourceOrder.customerId,
      invoiceDate: dates.invoiceDate,
      dueDate: dates.dueDate,
      reference: sourceOrder.orderNumber,
      notes: `Created from ${sourceOrder.orderNumber}.`,
      items: sourceOrder.items.map((item) => ({
        id: `invoice-${item.id}`,
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount,
      })),
      discount: sourceOrder.discount,
      taxRate: 0,
    };
  }

  return {
    customerId: initialCustomerId ?? "",
    invoiceDate: dates.invoiceDate,
    dueDate: dates.dueDate,
    reference: "",
    notes: "Thank you for your business.",
    items: defaultItems(products),
    discount: 0,
    taxRate: 0,
  };
}

function computePreviewTotals(items: readonly EditableLineItem[], discount: number, taxRate: number) {
  const subtotalPaise = items.reduce((sum, item) => sum + rupeesToPaise(getLineTotal(item)), 0);
  const discountPaise = rupeesToPaise(Math.max(0, discount));
  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
  const bps = percentToBasisPoints(taxRate);
  const taxPaise = Math.floor((taxablePaise * bps + 5000) / 10000);
  const totalPaise = taxablePaise + taxPaise;

  return {
    subtotal: paiseToRupees(subtotalPaise),
    discount: paiseToRupees(discountPaise),
    taxAmount: paiseToRupees(taxPaise),
    total: paiseToRupees(totalPaise),
  };
}

function InvoiceDraftPreview({
  values,
  customers,
  products,
  displayNumber,
}: {
  values: InvoiceBuilderValues;
  customers: readonly Customer[];
  products: readonly Product[];
  displayNumber: string;
}) {
  const customer = customers.find((candidate) => candidate.id === values.customerId);
  const preview = computePreviewTotals(values.items, values.discount, values.taxRate);

  return (
    <div className="rounded-lg border border-border bg-background p-4 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Invoice preview</p>
          <h3 className="mt-2 text-2xl font-bold">{displayNumber}</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Date {values.invoiceDate} · Due {values.dueDate}
          </p>
        </div>
        <div className="sm:text-right">
          <p className="font-semibold">{customer?.fullName ?? "Customer not selected"}</p>
          {customer?.mobile ? (
            <p className="mt-1 text-sm text-muted-foreground">{customer.mobile}</p>
          ) : null}
        </div>
      </div>
      <div className="mt-5 space-y-3">
        {values.items.map((item) => {
          const product = products.find((candidate) => candidate.id === item.productId);
          return (
            <div className="flex items-start justify-between gap-4 text-sm" key={item.id}>
              <div>
                <p className="font-medium">{product?.name ?? "Product"}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.quantity} × ₹{item.unitPrice.toLocaleString("en-IN")}
                </p>
              </div>
              <CurrencyDisplay amount={getLineTotal(item)} className="font-semibold" />
            </div>
          );
        })}
      </div>
      <dl className="mt-5 ml-auto max-w-xs space-y-2 border-t border-border pt-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Subtotal</dt>
          <dd><CurrencyDisplay amount={preview.subtotal} /></dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Discount</dt>
          <dd>− <CurrencyDisplay amount={preview.discount} /></dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Tax ({values.taxRate}%)</dt>
          <dd><CurrencyDisplay amount={preview.taxAmount} /></dd>
        </div>
        <div className="flex justify-between border-t border-border pt-3 text-base font-bold">
          <dt>Estimated total</dt>
          <dd><CurrencyDisplay amount={preview.total} /></dd>
        </div>
      </dl>
    </div>
  );
}

export function InvoiceBuilder({
  customers,
  products,
  initialInvoice,
  initialCustomerId,
  sourceOrder,
}: InvoiceBuilderProps) {
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);

  const [sendOpen, setSendOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [pendingValues, setPendingValues] = useState<InvoiceBuilderValues | null>(null);
  const [previewValues, setPreviewValues] = useState<InvoiceBuilderValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [createIdemKey, setCreateIdemKey] = useState(() => createIdempotencyKey());
  const [issueIdemKey, setIssueIdemKey] = useState(() => createIdempotencyKey());

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<InvoiceBuilderValues>({
    resolver: zodResolver(invoiceBuilderSchema),
    defaultValues: getDefaults(products, initialInvoice, sourceOrder, initialCustomerId),
  });

  // Confirmed/processing linked orders already hold inventory reservations in stock.
  const stockAllowances =
    sourceOrder && (sourceOrder.status === "confirmed" || sourceOrder.status === "processing")
      ? sourceOrder.items.reduce<Record<string, number>>((allowances, item) => {
          allowances[item.productId] = (allowances[item.productId] ?? 0) + item.quantity;
          return allowances;
        }, {})
      : {};

  const items = useWatch({ control, name: "items" }) ?? [];
  const documentDiscount = useWatch({ control, name: "discount" }) ?? 0;
  const taxRate = useWatch({ control, name: "taxRate" }) ?? 0;
  const customerId = useWatch({ control, name: "customerId" });
  const customer = customers.find((candidate) => candidate.id === customerId);

  const totals = computePreviewTotals(items, documentDiscount, taxRate);
  const isOrderLinked = Boolean(sourceOrder || initialInvoice?.orderId);
  const displayNumber = initialInvoice?.invoiceNumber ?? "Auto-assigned on issue";

  const validateTotalsAndStock = (values: InvoiceBuilderValues, action: SaveIntent): boolean => {
    const lineTotalSum = values.items.reduce((sum, item) => sum + getLineTotal(item), 0);
    if (values.discount > lineTotalSum) {
      setError("discount", { message: "Invoice discount cannot exceed the subtotal" });
      return false;
    }

    const overLineDiscount = values.items.find(
      (item) => item.discount > item.quantity * item.unitPrice
    );
    if (overLineDiscount) {
      setError("items", { message: "Line discount cannot exceed line gross amount" });
      return false;
    }

    if (action !== "draft" && !isOrderLinked) {
      const requestedByProduct = values.items.reduce<Record<string, number>>((acc, item) => {
        acc[item.productId] = (acc[item.productId] ?? 0) + item.quantity;
        return acc;
      }, {});
      const unavailable = Object.entries(requestedByProduct).find(([productId, qty]) => {
        const product = products.find((candidate) => candidate.id === productId);
        const available = product ? (product.availableStock ?? product.currentStock) : 0;
        return !product || qty > available + (stockAllowances[productId] ?? 0);
      });
      if (unavailable) {
        setError("items", { message: "One or more lines exceed available stock" });
        toast({
          title: "Insufficient stock",
          description: "Reduce quantities or save as draft before replenishing stock.",
          variant: "error",
        });
        return false;
      }
    }

    return true;
  };

  const applyServerFieldErrors = (fieldErrors?: Record<string, string>) => {
    if (!fieldErrors) return;
    const fieldMap: Record<string, keyof InvoiceBuilderValues> = {
      customerId: "customerId",
      invoiceDate: "invoiceDate",
      dueDate: "dueDate",
      reference: "reference",
      notes: "notes",
      discountMinor: "discount",
      taxRateBasisPoints: "taxRate",
      items: "items",
    };
    for (const [key, msg] of Object.entries(fieldErrors)) {
      const target = fieldMap[key];
      if (target) {
        setError(target, { message: msg });
      }
    }
  };

  const save = async (values: InvoiceBuilderValues, action: SaveIntent) => {
    if (!activeBusinessId || saving) return;
    setSaving(true);

    try {
      const lineInputs = values.items.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
        discountMinor: rupeesToPaise(item.discount),
      }));

      let saved = initialInvoice
        ? await apiClient.invoices.update(
            activeBusinessId,
            initialInvoice.id,
            {
              customerId: isOrderLinked ? undefined : values.customerId,
              invoiceDate: values.invoiceDate,
              dueDate: values.dueDate,
              reference: values.reference.trim() || null,
              notes: values.notes.trim() || null,
              discountMinor: rupeesToPaise(values.discount),
              taxRateBasisPoints: percentToBasisPoints(values.taxRate),
              items: lineInputs,
            },
            { version: initialInvoice.version }
          )
        : await apiClient.invoices.create(
            activeBusinessId,
            {
              customerId: values.customerId,
              orderId: sourceOrder?.id,
              invoiceDate: values.invoiceDate,
              dueDate: values.dueDate,
              reference: values.reference.trim() || undefined,
              notes: values.notes.trim() || undefined,
              discountMinor: rupeesToPaise(values.discount),
              taxRateBasisPoints: percentToBasisPoints(values.taxRate),
              items: lineInputs,
            },
            { idempotencyKey: createIdemKey }
          );

      if (action === "issue" || action === "send") {
        saved = await apiClient.invoices.issue(activeBusinessId, saved.id, {
          version: saved.version,
          idempotencyKey: issueIdemKey,
        });
        if (action === "send") {
          await apiClient.invoices.share(activeBusinessId, saved.id, "email");
        }
      }

      await invalidateInvoiceQueries(
        queryClient,
        activeBusinessId,
        saved.id,
        saved.orderId ?? sourceOrder?.id
      );
      setCreateIdemKey(createIdempotencyKey());
      setIssueIdemKey(createIdempotencyKey());
      setSendOpen(false);

      toast({
        title:
          action === "draft"
            ? initialInvoice
              ? "Draft invoice updated"
              : "Draft invoice saved"
            : action === "send"
              ? "Invoice issued and queued"
              : "Invoice issued",
        description: `${saved.invoiceNumber} is ready.`,
        variant: "success",
      });

      router.push(`/invoices/${saved.id}`);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError) {
        applyServerFieldErrors(error.fieldErrors);
        if (error.code === "version_conflict" && initialInvoice) {
          await invalidateInvoiceQueries(queryClient, activeBusinessId, initialInvoice.id);
          router.refresh();
        }
      }
      toast({
        title: "Invoice was not saved",
        description: formatInvoiceApiErrorDescription(error, "Could not save invoice."),
        variant: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (values: InvoiceBuilderValues, event?: BaseSyntheticEvent) => {
    const submitter = (event?.nativeEvent as SubmitEvent | undefined)
      ?.submitter as HTMLButtonElement | null | undefined;
    const action = (submitter?.value as SaveIntent | undefined) ?? "issue";
    if (!validateTotalsAndStock(values, action)) return;
    if (action === "send") {
      setPendingValues(values);
      setSendOpen(true);
      return;
    }
    void save(values, action);
  };

  const showPreview = handleSubmit((values) => {
    setPreviewValues(values);
    setPreviewOpen(true);
  });

  return (
    <>
      <form
        className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_22rem]"
        noValidate
        onSubmit={(e) => void handleSubmit(onSubmit)(e)}
      >
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
              <p className="text-sm text-muted-foreground">
                {isOrderLinked
                  ? "Customer is linked to the source order."
                  : "Choose who will receive this invoice."}
              </p>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Controller
                control={control}
                name="customerId"
                render={({ field }) => (
                  <div className="space-y-2">
                    <CustomerSelector
                      customers={customers}
                      disabled={isOrderLinked}
                      error={errors.customerId?.message}
                      name={field.name}
                      onBlur={field.onBlur}
                      onValueChange={field.onChange}
                      required
                      value={field.value}
                    />
                    {!isOrderLinked ? (
                      <Button asChild size="sm" variant="link">
                        <Link href="/customers/new">Add a new customer</Link>
                      </Button>
                    ) : null}
                  </div>
                )}
              />
              <div className="rounded-md border border-border bg-muted/50 p-4 text-sm">
                <p className="font-semibold">Billing address</p>
                {customer?.address ? (
                  <address className="mt-2 not-italic leading-6 text-muted-foreground">
                    {customer.address.line1}
                    {customer.address.line2 ? (
                      <>
                        <br />
                        {customer.address.line2}
                      </>
                    ) : null}
                  </address>
                ) : (
                  <p className="mt-2 leading-6 text-muted-foreground">
                    {customer
                      ? "No street address saved for this customer."
                      : "Select a customer to review their billing details."}
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Invoice details</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="invoice-number-preview">Invoice number</FieldLabel>
                <Input disabled id="invoice-number-preview" readOnly value={displayNumber} />
                <FieldDescription>
                  Sequential invoice numbers are assigned atomically when issued.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="invoice-reference">Reference</FieldLabel>
                <Input
                  id="invoice-reference"
                  placeholder="Purchase order or order number"
                  {...register("reference")}
                />
                {errors.reference ? <FieldError>{errors.reference.message}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="invoice-date" required>Invoice date</FieldLabel>
                <Input
                  id="invoice-date"
                  invalid={Boolean(errors.invoiceDate)}
                  type="date"
                  {...register("invoiceDate")}
                />
                {errors.invoiceDate ? <FieldError>{errors.invoiceDate.message}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="invoice-due-date" required>Due date</FieldLabel>
                <Input
                  id="invoice-due-date"
                  invalid={Boolean(errors.dueDate)}
                  type="date"
                  {...register("dueDate")}
                />
                {errors.dueDate ? <FieldError>{errors.dueDate.message}</FieldError> : null}
              </Field>
              <Field className="sm:col-span-2">
                <FieldLabel htmlFor="invoice-notes">Notes</FieldLabel>
                <Textarea id="invoice-notes" rows={3} {...register("notes")} />
                <FieldDescription>Payment terms or a short message for the customer.</FieldDescription>
                {errors.notes ? <FieldError>{errors.notes.message}</FieldError> : null}
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5 sm:pt-6">
              <LineItemsEditor
                allowOutOfStockSelection
                allowPriceEdit={false}
                error={errors.items?.message}
                items={items}
                onChange={(nextItems) =>
                  setValue("items", nextItems, { shouldDirty: true, shouldValidate: true })
                }
                products={products}
                stockAllowances={stockAllowances}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card>
            <CardHeader><CardTitle>Invoice total</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <Field>
                <FieldLabel htmlFor="invoice-discount">Invoice discount (₹)</FieldLabel>
                <Input
                  id="invoice-discount"
                  min={0}
                  step="0.01"
                  type="number"
                  {...register("discount", {
                    setValueAs: (val) =>
                      val === "" || val === null || Number.isNaN(Number(val)) ? 0 : Number(val),
                  })}
                />
                {errors.discount ? <FieldError>{errors.discount.message}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="invoice-tax">Tax rate</FieldLabel>
                <NativeSelect id="invoice-tax" {...register("taxRate", { valueAsNumber: true })}>
                  <option value="0">No tax (0%)</option>
                  <option value="5">5% GST</option>
                  <option value="12">12% GST</option>
                  <option value="18">18% GST</option>
                </NativeSelect>
                <FieldDescription>Server calculates and rounds GST deterministically.</FieldDescription>
              </Field>

              <dl className="space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd><CurrencyDisplay amount={totals.subtotal} /></dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Discount</dt>
                  <dd>− <CurrencyDisplay amount={totals.discount} /></dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Tax ({taxRate}%)</dt>
                  <dd><CurrencyDisplay amount={totals.taxAmount} /></dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-lg font-bold">
                  <dt>Grand total</dt>
                  <dd><CurrencyDisplay amount={totals.total} /></dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <div className="rounded-lg border border-info/20 bg-info-soft p-4 text-sm text-info">
            <div className="flex gap-2">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>
                {isOrderLinked
                  ? "Stock remains managed by the linked order. Final totals come from server catalog pricing."
                  : "Drafts do not deduct stock. Issuing validates available stock and locks the invoice number."}
              </p>
            </div>
          </div>

          <div className="grid gap-2">
            <Button
              disabled={saving}
              isLoading={saving}
              leadingIcon={FileCheck2}
              name="intent"
              type="submit"
              value="issue"
            >
              {initialInvoice ? "Save & issue invoice" : "Create & issue invoice"}
            </Button>
            <Button
              disabled={saving}
              leadingIcon={Mail}
              name="intent"
              type="submit"
              value="send"
              variant="secondary"
            >
              {initialInvoice ? "Issue & queue email" : "Issue & send"}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button
                disabled={saving}
                leadingIcon={Save}
                name="intent"
                type="submit"
                value="draft"
                variant="outline"
              >
                {initialInvoice ? "Update draft" : "Save draft"}
              </Button>
              <Button
                disabled={saving}
                leadingIcon={Eye}
                onClick={() => void showPreview()}
                type="button"
                variant="outline"
              >
                Preview
              </Button>
            </div>
            <Button
              disabled={saving}
              leadingIcon={X}
              onClick={() => setCancelOpen(true)}
              type="button"
              variant="ghost"
            >
              Cancel
            </Button>
          </div>
        </aside>
      </form>

      <Dialog onOpenChange={setPreviewOpen} open={previewOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Invoice preview</DialogTitle>
            <DialogDescription>Review customer, items, and totals before saving.</DialogDescription>
          </DialogHeader>
          {previewValues ? (
            <InvoiceDraftPreview
              customers={customers}
              displayNumber={displayNumber}
              products={products}
              values={previewValues}
            />
          ) : null}
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Close preview</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => !saving && setSendOpen(open)} open={sendOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue and queue invoice email?</DialogTitle>
            <DialogDescription>
              This assigns a final invoice number, validates stock, and queues email delivery for the customer.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={saving} variant="outline">Keep editing</Button>
            </DialogClose>
            <Button
              isLoading={saving}
              leadingIcon={Mail}
              onClick={() => pendingValues && void save(pendingValues, "send")}
            >
              Confirm and issue
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setCancelOpen} open={cancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard your changes?</DialogTitle>
            <DialogDescription>
              Unsaved invoice changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild><Button variant="outline">Continue editing</Button></DialogClose>
            <Button asChild variant="destructive">
              <Link href={initialInvoice ? `/invoices/${initialInvoice.id}` : "/invoices"}>
                Discard changes
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
