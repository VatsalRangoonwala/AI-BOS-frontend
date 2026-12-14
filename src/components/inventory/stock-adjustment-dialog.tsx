"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, SlidersHorizontal } from "lucide-react";
import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { createIdempotencyKey } from "@/components/orders/order-utils";
import { useBusinessProductsQuery } from "@/components/products/product-catalogue";
import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  Textarea,
} from "@/components/ui";
import { ApiError, apiClient, type StockAdjustmentInput } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";

const adjustmentSchema = z.object({
  productId: z.string().min(1, "Choose a product."),
  direction: z.enum(["add", "remove"]),
  quantity: z
    .number({ error: "Enter a quantity." })
    .int("Use a whole-number quantity.")
    .positive("Quantity must be greater than zero."),
  reason: z.string().trim().min(3, "Choose or enter a reason."),
  notes: z.string().trim().max(300, "Keep notes under 300 characters."),
});

type AdjustmentFormValues = z.infer<typeof adjustmentSchema>;

export type StockAdjustmentDraft = {
  productId: string;
  previousQuantity: number;
  changedQuantity: number;
  newQuantity: number;
  reason: string;
  notes?: string;
};

type StockAdjustmentDialogProps = {
  productId?: string;
  trigger?: ReactNode;
  onAdjusted?: (adjustment: StockAdjustmentDraft) => void;
};

function movementTypeForReason(reason: string): StockAdjustmentInput["movementType"] {
  switch (reason) {
    case "Supplier delivery":
      return "received";
    case "Damaged stock":
      return "damaged";
    case "Customer return":
    case "Supplier return":
      return "returned";
    default:
      return "adjustment";
  }
}

export function StockAdjustmentDialog({
  productId,
  trigger,
  onAdjusted,
}: StockAdjustmentDialogProps) {
  const [open, setOpen] = useState(false);
  const formId = useId();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const productsQuery = useBusinessProductsQuery();
  const liveProducts = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const defaultProductId = productId ?? liveProducts[0]?.id ?? "";

  const {
    register,
    handleSubmit,
    reset,
    setError,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<AdjustmentFormValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: {
      productId: defaultProductId,
      direction: "add",
      quantity: 1,
      reason: "Stock count correction",
      notes: "",
    },
  });

  const selectedProductId = useWatch({ control, name: "productId" });
  const direction = useWatch({ control, name: "direction" });
  const quantity = useWatch({ control, name: "quantity" });

  useEffect(() => {
    if (productId) {
      setValue("productId", productId);
    } else if (!selectedProductId && liveProducts[0]?.id) {
      setValue("productId", liveProducts[0].id);
    }
  }, [liveProducts, productId, selectedProductId, setValue]);

  const selectedProduct = useMemo(
    () => liveProducts.find((product) => product.id === selectedProductId),
    [liveProducts, selectedProductId]
  );

  const signedQuantity = Number.isFinite(quantity)
    ? direction === "remove"
      ? -quantity
      : quantity
    : 0;
  const projectedStock = (selectedProduct?.currentStock ?? 0) + signedQuantity;

  const closeAndReset = () => {
    setOpen(false);
    reset({
      productId: productId ?? liveProducts[0]?.id ?? "",
      direction: "add",
      quantity: 1,
      reason: "Stock count correction",
      notes: "",
    });
  };

  const submit = handleSubmit(async (values) => {
    if (!activeBusinessId) return;
    const product = liveProducts.find((candidate) => candidate.id === values.productId);
    if (!product) {
      setError("productId", { message: "Select a valid product." });
      return;
    }

    const changedQuantity = values.direction === "remove" ? -values.quantity : values.quantity;
    const newQuantity = product.currentStock + changedQuantity;
    if (newQuantity < 0) {
      setError("quantity", {
        message: `Only ${product.currentStock} ${product.unit}${
          product.currentStock === 1 ? "" : "s"
        } are on hand.`,
      });
      return;
    }

    try {
      await apiClient.inventory.adjust(activeBusinessId, {
        productId: product.id,
        quantity: changedQuantity,
        movementType: movementTypeForReason(values.reason),
        notes: values.notes ? `${values.reason}: ${values.notes}` : values.reason,
        idempotencyKey: createIdempotencyKey(),
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory-movements", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["product", activeBusinessId, product.id] }),
        queryClient.invalidateQueries({
          queryKey: ["product-movements", activeBusinessId, product.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", activeBusinessId] }),
      ]);

      onAdjusted?.({
        productId: product.id,
        previousQuantity: product.currentStock,
        changedQuantity,
        newQuantity,
        reason: values.reason,
        notes: values.notes || undefined,
      });

      toast({
        title: "Stock adjustment recorded",
        description: `${product.name} updated from ${product.currentStock} to ${newQuantity} ${product.unit}${
          newQuantity === 1 ? "" : "s"
        }.`,
        variant: "success",
      });
      closeAndReset();
    } catch (err: unknown) {
      toast({
        title: "Adjustment failed",
        description:
          err instanceof ApiError
            ? err.message
            : "Could not record stock adjustment.",
        variant: "error",
      });
    }
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) setOpen(true);
        else closeAndReset();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" leadingIcon={SlidersHorizontal}>
            Adjust stock
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Adjust inventory</DialogTitle>
          <DialogDescription>
            Record a stock movement in the inventory ledger. Changes update product availability immediately.
          </DialogDescription>
        </DialogHeader>

        {!liveProducts.length && !productsQuery.isLoading ? (
          <p className="rounded-xl border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
            Add at least one product before recording a stock adjustment.
          </p>
        ) : (
          <form id={formId} onSubmit={submit} noValidate className="grid gap-5">
            <Field>
              <FieldLabel htmlFor={`${formId}-product`} required>
                Product
              </FieldLabel>
              <NativeSelect
                id={`${formId}-product`}
                disabled={Boolean(productId) || productsQuery.isLoading}
                invalid={Boolean(errors.productId)}
                aria-describedby={errors.productId ? `${formId}-product-error` : undefined}
                {...register("productId")}
              >
                {!liveProducts.length ? (
                  <option value="">Loading products…</option>
                ) : (
                  liveProducts.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} ({product.sku})
                    </option>
                  ))
                )}
              </NativeSelect>
              {productId ? (
                <input type="hidden" value={productId} {...register("productId")} />
              ) : null}
              {errors.productId ? (
                <FieldError id={`${formId}-product-error`}>{errors.productId.message}</FieldError>
              ) : (
                <FieldDescription>
                  Current stock: {selectedProduct?.currentStock ?? 0}{" "}
                  {selectedProduct?.unit ?? "units"}
                </FieldDescription>
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor={`${formId}-direction`} required>
                  Movement
                </FieldLabel>
                <NativeSelect id={`${formId}-direction`} {...register("direction")}>
                  <option value="add">Add stock</option>
                  <option value="remove">Remove stock</option>
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel htmlFor={`${formId}-quantity`} required>
                  Quantity
                </FieldLabel>
                <Input
                  id={`${formId}-quantity`}
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  invalid={Boolean(errors.quantity)}
                  aria-describedby={errors.quantity ? `${formId}-quantity-error` : undefined}
                  {...register("quantity", { valueAsNumber: true })}
                />
                {errors.quantity ? (
                  <FieldError id={`${formId}-quantity-error`}>{errors.quantity.message}</FieldError>
                ) : null}
              </Field>
            </div>

            <div
              className={`flex items-center gap-3 rounded-xl border p-3 ${
                projectedStock < 0
                  ? "border-destructive/25 bg-danger-soft text-destructive"
                  : "border-border bg-muted/50"
              }`}
              aria-live="polite"
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-lg ${
                  direction === "remove"
                    ? "bg-danger-soft text-destructive"
                    : "bg-success-soft text-success"
                }`}
              >
                {direction === "remove" ? <Minus className="size-4" /> : <Plus className="size-4" />}
              </span>
              <p className="text-sm">
                Projected stock: <strong className="tabular-nums">{projectedStock}</strong>{" "}
                {selectedProduct?.unit ?? "units"}
              </p>
            </div>

            <Field>
              <FieldLabel htmlFor={`${formId}-reason`} required>
                Reason
              </FieldLabel>
              <NativeSelect
                id={`${formId}-reason`}
                invalid={Boolean(errors.reason)}
                aria-describedby={errors.reason ? `${formId}-reason-error` : undefined}
                {...register("reason")}
              >
                <option value="Stock count correction">Stock count correction</option>
                <option value="Supplier delivery">Supplier delivery</option>
                <option value="Damaged stock">Damaged stock</option>
                <option value="Customer return">Customer return</option>
                <option value="Supplier return">Supplier return</option>
              </NativeSelect>
              {errors.reason ? (
                <FieldError id={`${formId}-reason-error`}>{errors.reason.message}</FieldError>
              ) : null}
            </Field>

            <Field>
              <FieldLabel htmlFor={`${formId}-notes`} optional>
                Notes
              </FieldLabel>
              <Textarea
                id={`${formId}-notes`}
                rows={3}
                placeholder="Add a supplier reference, count note or explanation"
                invalid={Boolean(errors.notes)}
                aria-describedby={errors.notes ? `${formId}-notes-error` : undefined}
                {...register("notes")}
              />
              {errors.notes ? (
                <FieldError id={`${formId}-notes-error`}>{errors.notes.message}</FieldError>
              ) : null}
            </Field>
          </form>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={closeAndReset}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            disabled={!liveProducts.length}
            isLoading={isSubmitting}
            loadingText="Recording…"
          >
            Record adjustment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
