"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ClipboardCheck, Info, PackagePlus, Save, UserPlus, X } from "lucide-react";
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
  EmptyState,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  Textarea,
} from "@/components/ui";
import { ApiError, apiClient, rupeesToPaise } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Customer, Order, Product } from "@/types";
import { createIdempotencyKey, formatApiErrorDescription } from "./order-utils";

const orderSchema = z.object({
  customerId: z.string().min(1, "Select a customer"),
  orderNumber: z.string().trim().max(32, "Keep order number under 32 characters"),
  orderDate: z.string().min(1, "Choose an order date"),
  status: z.enum(["draft", "pending", "confirmed", "processing"]),
  notes: z.string().trim().max(500, "Keep notes under 500 characters"),
  discount: z.number().min(0, "Discount cannot be negative"),
  items: z
    .array(
      z.object({
        id: z.string(),
        productId: z.string().min(1, "Choose a product"),
        quantity: z.number().int().min(1, "Quantity must be at least 1"),
        unitPrice: z.number().min(0, "Price cannot be negative"),
        discount: z.number().min(0, "Discount cannot be negative"),
      })
    )
    .min(1, "Add at least one product"),
});

type OrderBuilderValues = z.infer<typeof orderSchema>;
type OrderIntent = "draft" | "create";

function getInitialItems(products: readonly Product[], order?: Order): EditableLineItem[] {
  if (order && order.items.length > 0) {
    return order.items.map((item, idx) => ({
      id: item.id || `order-line-${idx + 1}`,
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount: item.discount,
    }));
  }
  const product =
    products.find((candidate) => (candidate.availableStock ?? candidate.currentStock) > 0) ??
    products[0];
  return product
    ? [
        {
          id: "order-line-1",
          productId: product.id,
          quantity: 1,
          unitPrice: product.sellingPrice,
          discount: 0,
        },
      ]
    : [];
}

export function OrderBuilder({
  customers,
  products,
  order,
}: {
  customers: readonly Customer[];
  products: readonly Product[];
  order?: Order;
}) {
  const isEditing = Boolean(order);
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [submissionKeys, setSubmissionKeys] = useState<{
    fingerprint: string;
    createKey: string;
    confirmKey: string;
    processKey: string;
  } | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const initialStatus: "draft" | "pending" | "confirmed" | "processing" =
    order && (order.status === "draft" || order.status === "pending") ? order.status : "pending";

  const {
    control,
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<OrderBuilderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      customerId: order?.customerId ?? "",
      orderNumber: order?.orderNumber ?? "",
      orderDate: order ? order.orderDate.slice(0, 10) : today,
      status: initialStatus,
      notes: order?.notes ?? "",
      discount: order?.discount ?? 0,
      items: getInitialItems(products, order),
    },
  });

  const items = useWatch({ control, name: "items" }) ?? [];
  const discount = useWatch({ control, name: "discount" }) ?? 0;
  const subtotal = items.reduce((sum, item) => sum + getLineTotal(item), 0);
  const total = Math.max(0, subtotal - (Number.isFinite(discount) ? discount : 0));

  if (customers.length === 0) {
    return (
      <EmptyState
        action={{ label: "Add customer", href: "/customers/new" }}
        description="Add at least one customer before creating an order."
        icon={UserPlus}
        title="No customers yet"
      />
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        action={{ label: "Add product", href: "/products/new" }}
        description="Add at least one product to your catalogue before creating an order."
        icon={PackagePlus}
        title="No products yet"
      />
    );
  }

  const getSubmissionKeys = (fingerprint: string) => {
    if (submissionKeys?.fingerprint === fingerprint) {
      return submissionKeys;
    }
    const next = {
      fingerprint,
      createKey: createIdempotencyKey(),
      confirmKey: createIdempotencyKey(),
      processKey: createIdempotencyKey(),
    };
    setSubmissionKeys(next);
    return next;
  };

  const submit = async (values: OrderBuilderValues, event?: BaseSyntheticEvent) => {
    if (!activeBusinessId) {
      toast({
        title: "No active business",
        description: "Select a business workspace before saving an order.",
        variant: "error",
      });
      return;
    }

    const submitter = (event?.nativeEvent as SubmitEvent | undefined)?.submitter as
      | HTMLButtonElement
      | null
      | undefined;
    const intent = (submitter?.value as OrderIntent | undefined) ?? "create";

    const computedSubtotal = values.items.reduce((sum, item) => sum + getLineTotal(item), 0);
    const safeOrderDiscount = Number.isFinite(values.discount) ? values.discount : 0;
    if (safeOrderDiscount > computedSubtotal) {
      setError("discount", { message: "Order discount cannot exceed the subtotal" });
      return;
    }

    for (const item of values.items) {
      if (item.discount > item.quantity * item.unitPrice) {
        setError("items", { message: "Line discount cannot exceed the line subtotal" });
        return;
      }
    }

    const wantsConfirm =
      !isEditing &&
      intent !== "draft" &&
      (values.status === "confirmed" || values.status === "processing");

    if (wantsConfirm) {
      const requestedByProduct = new Map<string, number>();
      for (const item of values.items) {
        requestedByProduct.set(
          item.productId,
          (requestedByProduct.get(item.productId) ?? 0) + item.quantity
        );
      }
      for (const [productId, requestedQty] of requestedByProduct.entries()) {
        const product = products.find((candidate) => candidate.id === productId);
        const available = product ? product.availableStock ?? product.currentStock : 0;
        if (!product || requestedQty > available) {
          setError("items", { message: "One or more lines exceed available stock" });
          toast({
            title: "Check stock quantities",
            description:
              "Reduce quantities or save as draft/pending before confirming this order.",
            variant: "error",
          });
          return;
        }
      }
    }

    const linePayload = values.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      discountMinor: rupeesToPaise(item.discount),
    }));

    setSaving(true);
    try {
      if (isEditing && order) {
        const nextStatus: "draft" | "pending" =
          intent === "draft"
            ? "draft"
            : values.status === "draft" || values.status === "pending"
              ? values.status
              : "pending";
        const updated = await apiClient.orders.update(
          activeBusinessId,
          order.id,
          {
            customerId: values.customerId,
            orderDate: values.orderDate,
            status: nextStatus,
            discountMinor: rupeesToPaise(safeOrderDiscount),
            notes: values.notes ? values.notes : null,
            items: linePayload,
          },
          { version: order.version }
        );
        void queryClient.invalidateQueries({ queryKey: ["orders", activeBusinessId] });
        void queryClient.invalidateQueries({ queryKey: ["order", activeBusinessId, order.id] });
        toast({
          title: "Order updated",
          description: `${updated.orderNumber} changes were saved.`,
          variant: "success",
        });
        router.push(`/orders/${updated.id}`);
        return;
      }

      const initialCreateStatus: "draft" | "pending" =
        intent === "draft" || values.status === "draft" ? "draft" : "pending";
      const createPayload = {
        customerId: values.customerId,
        orderNumber: values.orderNumber.trim() ? values.orderNumber.trim() : undefined,
        orderDate: values.orderDate,
        status: initialCreateStatus,
        discountMinor: rupeesToPaise(safeOrderDiscount),
        notes: values.notes ? values.notes : undefined,
        source: "web" as const,
        items: linePayload,
      };

      const keys = getSubmissionKeys(
        JSON.stringify({ intent, status: values.status, createPayload })
      );
      const created = await apiClient.orders.create(activeBusinessId, createPayload, {
        idempotencyKey: keys.createKey,
      });

      let finalOrder = created;
      if (wantsConfirm) {
        try {
          const confirmed = await apiClient.orders.confirm(activeBusinessId, created.id, {
            idempotencyKey: keys.confirmKey,
            version: created.version,
          });
          finalOrder = confirmed;
          if (values.status === "processing") {
            finalOrder = await apiClient.orders.process(activeBusinessId, confirmed.id, {
              idempotencyKey: keys.processKey,
              version: confirmed.version,
            });
          }
        } catch (transitionErr) {
          setSubmissionKeys(null);
          void queryClient.invalidateQueries({ queryKey: ["orders", activeBusinessId] });
          void queryClient.invalidateQueries({ queryKey: ["order", activeBusinessId, created.id] });
          toast({
            title: "Order saved as pending",
            description: `${created.orderNumber} was created, but confirmation failed: ${formatApiErrorDescription(
              transitionErr,
              "Unable to reserve stock."
            )}`,
            variant: "error",
          });
          router.push(`/orders/${created.id}`);
          return;
        }
      }

      setSubmissionKeys(null);
      void queryClient.invalidateQueries({ queryKey: ["orders", activeBusinessId] });
      void queryClient.invalidateQueries({ queryKey: ["order", activeBusinessId, finalOrder.id] });
      void queryClient.invalidateQueries({ queryKey: ["products", activeBusinessId] });
      void queryClient.invalidateQueries({ queryKey: ["inventory", activeBusinessId] });

      const customerName =
        customers.find((customer) => customer.id === values.customerId)?.fullName ?? "the customer";
      toast({
        title: intent === "draft" ? "Order draft saved" : "Order created",
        description: `${finalOrder.orderNumber} (${finalOrder.status}) is ready for ${customerName}.`,
        variant: "success",
      });
      router.push(`/orders/${finalOrder.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        if (err.fieldErrors.customerId) setError("customerId", { message: err.fieldErrors.customerId });
        if (err.fieldErrors.orderNumber) setError("orderNumber", { message: err.fieldErrors.orderNumber });
        if (err.fieldErrors.orderDate) setError("orderDate", { message: err.fieldErrors.orderDate });
        if (err.fieldErrors.discountMinor) setError("discount", { message: err.fieldErrors.discountMinor });
        if (err.fieldErrors.notes) setError("notes", { message: err.fieldErrors.notes });
        if (err.fieldErrors.items) setError("items", { message: err.fieldErrors.items });
      }
      toast({
        title: isEditing ? "Order was not updated" : "Order was not saved",
        description: formatApiErrorDescription(err, "Please check the fields and try again."),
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
        onSubmit={(event) => void handleSubmit(submit)(event)}
      >
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Customer and order</CardTitle>
              <p className="text-sm text-muted-foreground">
                Start with the customer, date and starting workflow status.
              </p>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <Controller
                control={control}
                name="customerId"
                render={({ field }) => (
                  <CustomerSelector
                    customers={customers}
                    error={errors.customerId?.message}
                    name={field.name}
                    onBlur={field.onBlur}
                    onValueChange={field.onChange}
                    required
                    value={field.value}
                  />
                )}
              />
              <Field>
                <FieldLabel htmlFor="order-number" optional={!isEditing}>
                  Order number
                </FieldLabel>
                <Input
                  className={isEditing ? "bg-muted/50 text-muted-foreground" : undefined}
                  id="order-number"
                  invalid={Boolean(errors.orderNumber)}
                  placeholder="Auto-generated (e.g. ORD-1001)"
                  readOnly={isEditing}
                  {...register("orderNumber")}
                />
                {errors.orderNumber ? (
                  <FieldError>{errors.orderNumber.message}</FieldError>
                ) : (
                  <FieldDescription>
                    {isEditing
                      ? "Order numbers cannot be changed after creation."
                      : "Leave blank to auto-generate sequentially."}
                  </FieldDescription>
                )}
              </Field>
              <Field>
                <FieldLabel htmlFor="order-date" required>
                  Order date
                </FieldLabel>
                <Input id="order-date" type="date" {...register("orderDate")} />
                {errors.orderDate ? <FieldError>{errors.orderDate.message}</FieldError> : null}
              </Field>
              <Field>
                <FieldLabel htmlFor="order-status">Order status</FieldLabel>
                <NativeSelect id="order-status" {...register("status")}>
                  <option value="draft">Draft (no stock reserved)</option>
                  <option value="pending">Pending (awaiting confirmation)</option>
                  {!isEditing ? (
                    <>
                      <option value="confirmed">Confirmed (reserves stock)</option>
                      <option value="processing">Processing (reserves stock)</option>
                    </>
                  ) : null}
                </NativeSelect>
              </Field>
              <Field className="md:col-span-2">
                <FieldLabel htmlFor="order-notes" optional>
                  Order notes
                </FieldLabel>
                <Textarea
                  id="order-notes"
                  placeholder="Pickup, delivery or customer instructions"
                  rows={3}
                  {...register("notes")}
                />
                <FieldDescription>These notes stay with the order record.</FieldDescription>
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
                heading="Order products"
                items={items}
                onChange={(nextItems) =>
                  setValue("items", nextItems, { shouldDirty: true, shouldValidate: true })
                }
                products={products}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <Card>
            <CardHeader>
              <CardTitle>Order total</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Field>
                <FieldLabel htmlFor="order-discount">Order discount (₹)</FieldLabel>
                <Input
                  id="order-discount"
                  min={0}
                  step="0.01"
                  type="number"
                  {...register("discount", { valueAsNumber: true })}
                />
                {errors.discount ? <FieldError>{errors.discount.message}</FieldError> : null}
              </Field>
              <dl className="space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd>
                    <CurrencyDisplay amount={subtotal} />
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-muted-foreground">Discount</dt>
                  <dd>
                    − <CurrencyDisplay amount={Number.isFinite(discount) ? discount : 0} />
                  </dd>
                </div>
                <div className="flex justify-between border-t border-border pt-3 text-lg font-bold">
                  <dt>Total</dt>
                  <dd>
                    <CurrencyDisplay amount={total} />
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <div className="rounded-lg border border-info/20 bg-info-soft p-4 text-sm text-info">
            <div className="flex gap-2">
              <Info className="mt-0.5 size-4 shrink-0" />
              <p>
                Totals and payment status are verified server-side. Creating an order does not
                collect payment.
              </p>
            </div>
          </div>

          <div className="grid gap-2">
            <Button
              isLoading={saving}
              leadingIcon={ClipboardCheck}
              name="intent"
              type="submit"
              value="create"
            >
              {isEditing ? "Save changes" : "Create order"}
            </Button>
            {!isEditing ? (
              <Button
                disabled={saving}
                leadingIcon={Save}
                name="intent"
                type="submit"
                value="draft"
                variant="outline"
              >
                Save draft
              </Button>
            ) : null}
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

      <Dialog onOpenChange={setCancelOpen} open={cancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{isEditing ? "Discard changes?" : "Discard this order?"}</DialogTitle>
            <DialogDescription>
              All unsaved customer, product and pricing changes will be lost.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Continue editing</Button>
            </DialogClose>
            <Button asChild variant="destructive">
              <Link href={order ? `/orders/${order.id}` : "/orders"}>Discard changes</Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
