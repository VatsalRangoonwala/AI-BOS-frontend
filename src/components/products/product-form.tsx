"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Barcode, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  Textarea,
  buttonStyles,
} from "@/components/ui";
import { ApiError, apiClient, rupeesToPaise } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Product } from "@/types";
import { useBusinessProductsQuery } from "./product-catalogue";

const units = ["piece", "box", "pack", "kilogram", "gram", "litre", "metre"] as const;
const categories = [
  "General",
  "Audio",
  "Chargers",
  "Garments",
  "Power Banks",
  "Cables",
  "Computer Accessories",
  "Other",
];

const productSchema = z
  .object({
    name: z.string().trim().min(2, "Enter a product name."),
    sku: z.string().trim().min(3, "SKU must contain at least 3 characters."),
    barcode: z.string().trim().regex(/^\d{8,14}$/, "Use an 8–14 digit barcode.").or(z.literal("")),
    category: z.string().min(1, "Choose a category."),
    description: z.string().trim().max(500).optional(),
    purchasePrice: z.number().min(0, "Purchase price cannot be negative."),
    sellingPrice: z.number().min(0, "Selling price cannot be negative."),
    openingStock: z.number().int("Use a whole-number quantity.").min(0, "Stock cannot be negative."),
    lowStockThreshold: z
      .number()
      .int("Use a whole-number threshold.")
      .min(0, "Threshold cannot be negative."),
    unit: z.enum(units),
  })
  .refine((values) => values.sellingPrice >= values.purchasePrice, {
    path: ["sellingPrice"],
    message: "Selling price should not be below purchase price.",
  });

type ProductFormValues = z.infer<typeof productSchema>;

export function ProductForm({ product }: { product?: Product }) {
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const productsQuery = useBusinessProductsQuery();
  const existingProducts = useMemo(() => productsQuery.data ?? [], [productsQuery.data]);

  const initialUnit = units.includes(product?.unit as (typeof units)[number])
    ? (product!.unit as (typeof units)[number])
    : "piece";

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: {
      name: product?.name ?? "",
      sku: product?.sku ?? "",
      barcode: product?.barcode ?? "",
      category: product?.category || "General",
      description: product?.description ?? "",
      purchasePrice: product?.purchasePrice ?? 0,
      sellingPrice: product?.sellingPrice ?? 0,
      openingStock: product?.currentStock ?? 0,
      lowStockThreshold: product?.lowStockThreshold ?? 5,
      unit: initialUnit,
    },
  });

  const sku = useWatch({ control, name: "sku" });
  const barcode = useWatch({ control, name: "barcode" });
  const duplicate = useMemo(
    () =>
      existingProducts.find(
        (candidate) =>
          candidate.id !== product?.id &&
          (candidate.sku.toLowerCase() === sku.trim().toLowerCase() ||
            (Boolean(barcode) && candidate.barcode === barcode.trim()))
      ),
    [barcode, existingProducts, product?.id, sku]
  );

  const productCategory = product?.category;
  const categoryOptions = useMemo(() => {
    const base = new Set(categories);
    if (productCategory) base.add(productCategory);
    return [...base];
  }, [productCategory]);

  const submit = handleSubmit(async (values) => {
    if (!activeBusinessId) return;

    try {
      let targetProductId = product?.id;
      if (product) {
        await apiClient.products.update(activeBusinessId, product.id, {
          name: values.name,
          barcode: values.barcode || undefined,
          category: values.category,
          description: values.description || undefined,
          unit: values.unit,
          salePriceMinor: rupeesToPaise(values.sellingPrice),
          costPriceMinor: rupeesToPaise(values.purchasePrice),
          reorderLevel: values.lowStockThreshold,
        });
      } else {
        const created = await apiClient.products.create(activeBusinessId, {
          name: values.name,
          sku: values.sku,
          barcode: values.barcode || undefined,
          category: values.category,
          description: values.description || undefined,
          unit: values.unit,
          salePriceMinor: rupeesToPaise(values.sellingPrice),
          costPriceMinor: rupeesToPaise(values.purchasePrice),
          reorderLevel: values.lowStockThreshold,
          initialStock: values.openingStock,
        });
        targetProductId = created.id;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", activeBusinessId] }),
        ...(targetProductId
          ? [
              queryClient.invalidateQueries({
                queryKey: ["product", activeBusinessId, targetProductId],
              }),
            ]
          : []),
      ]);

      toast({
        title: product ? "Product updated" : "Product added",
        description: `${values.name} is saved to your business catalogue.`,
        variant: "success",
      });
      router.push(targetProductId ? `/products/${targetProductId}` : "/products");
    } catch (err: unknown) {
      toast({
        title: "Could not save product",
        description:
          err instanceof ApiError
            ? err.message
            : "Please review product details and try again.",
        variant: "error",
      });
    }
  });

  const errorId = (name: keyof ProductFormValues) =>
    errors[name] ? `${name}-error` : undefined;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Product information</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Core catalogue details visible in orders and invoices.
          </p>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="name" required>
              Product name
            </FieldLabel>
            <Input
              id="name"
              placeholder="Samsung 25W USB-C Charger"
              invalid={Boolean(errors.name)}
              aria-describedby={errorId("name")}
              {...register("name")}
            />
            {errors.name ? <FieldError id="name-error">{errors.name.message}</FieldError> : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="sku" required>
              SKU
            </FieldLabel>
            <Input
              id="sku"
              autoCapitalize="characters"
              placeholder="SAM-CH-25W"
              disabled={Boolean(product)}
              invalid={Boolean(errors.sku)}
              aria-describedby={
                errors.sku ? "sku-error" : duplicate ? "duplicate-warning" : undefined
              }
              {...register("sku")}
            />
            {errors.sku ? <FieldError id="sku-error">{errors.sku.message}</FieldError> : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="barcode" optional>
              Barcode
            </FieldLabel>
            <div className="relative">
              <Barcode className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="barcode"
                inputMode="numeric"
                className="pl-9"
                placeholder="8904130886474"
                invalid={Boolean(errors.barcode)}
                aria-describedby={
                  errors.barcode
                    ? "barcode-error"
                    : duplicate
                      ? "duplicate-warning"
                      : undefined
                }
                {...register("barcode")}
              />
            </div>
            {errors.barcode ? (
              <FieldError id="barcode-error">{errors.barcode.message}</FieldError>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="category" required>
              Category
            </FieldLabel>
            <NativeSelect id="category" invalid={Boolean(errors.category)} {...register("category")}>
              {categoryOptions.map((cat) => (
                <option value={cat} key={cat}>
                  {cat}
                </option>
              ))}
            </NativeSelect>
            {errors.category ? <FieldError>{errors.category.message}</FieldError> : null}
          </Field>

          {duplicate ? (
            <div
              id="duplicate-warning"
              role="status"
              className="sm:col-span-2 rounded-xl border border-warning/25 bg-warning-soft p-3 text-sm text-warning"
            >
              SKU or barcode matches <strong>{duplicate.name}</strong>. Verify before saving.
            </div>
          ) : null}

          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="description" optional>
              Description
            </FieldLabel>
            <Textarea
              id="description"
              invalid={Boolean(errors.description)}
              aria-describedby={errorId("description")}
              placeholder="Key product specifications or packaging details"
              {...register("description")}
            />
            {errors.description ? (
              <FieldError id="description-error">{errors.description.message}</FieldError>
            ) : null}
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pricing and stock</CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            Opening stock seeds the initial inventory ledger balance. Subsequent stock changes use inventory adjustments.
          </p>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="purchasePrice" required>
              Purchase price
            </FieldLabel>
            <Input
              id="purchasePrice"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              invalid={Boolean(errors.purchasePrice)}
              {...register("purchasePrice", { valueAsNumber: true })}
            />
            {errors.purchasePrice ? (
              <FieldError>{errors.purchasePrice.message}</FieldError>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="sellingPrice" required>
              Selling price
            </FieldLabel>
            <Input
              id="sellingPrice"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              invalid={Boolean(errors.sellingPrice)}
              {...register("sellingPrice", { valueAsNumber: true })}
            />
            {errors.sellingPrice ? (
              <FieldError>{errors.sellingPrice.message}</FieldError>
            ) : null}
          </Field>

          <Field>
            <FieldLabel htmlFor="unit" required>
              Unit type
            </FieldLabel>
            <NativeSelect id="unit" {...register("unit")}>
              {units.map((unit) => (
                <option value={unit} key={unit}>
                  {unit.charAt(0).toUpperCase() + unit.slice(1)}
                </option>
              ))}
            </NativeSelect>
          </Field>

          <Field>
            <FieldLabel htmlFor="openingStock" required={!product}>
              {product ? "Current stock" : "Opening stock"}
            </FieldLabel>
            <Input
              id="openingStock"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              disabled={Boolean(product)}
              invalid={Boolean(errors.openingStock)}
              {...register("openingStock", { valueAsNumber: true })}
            />
            {errors.openingStock ? (
              <FieldError>{errors.openingStock.message}</FieldError>
            ) : (
              <FieldDescription>
                {product
                  ? "Use Adjust stock on the product or Inventory page to change on-hand stock."
                  : "Initial units recorded as an opening stock movement."}
              </FieldDescription>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="lowStockThreshold" required>
              Low-stock threshold
            </FieldLabel>
            <Input
              id="lowStockThreshold"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              invalid={Boolean(errors.lowStockThreshold)}
              {...register("lowStockThreshold", { valueAsNumber: true })}
            />
            {errors.lowStockThreshold ? (
              <FieldError>{errors.lowStockThreshold.message}</FieldError>
            ) : null}
          </Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-24 z-20 flex flex-col-reverse gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:justify-end lg:bottom-3">
        <Link
          href={product ? `/products/${product.id}` : "/products"}
          className={buttonStyles({ variant: "outline" })}
        >
          Cancel
        </Link>
        <Button
          type="submit"
          leadingIcon={Save}
          isLoading={isSubmitting}
          loadingText="Saving product…"
        >
          {product ? "Save changes" : "Add product"}
        </Button>
      </div>
    </form>
  );
}
