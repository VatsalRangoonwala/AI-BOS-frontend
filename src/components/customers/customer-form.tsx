"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Save, UserRoundPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";

import { fetchAllCustomers, invalidatePaymentQueries } from "@/components/payments/payment-utils";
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
  Textarea,
  buttonStyles,
} from "@/components/ui";
import { apiClient, toFrontendCustomer } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatIndianPhone } from "@/lib/utils";
import type { Customer } from "@/types";

const customerSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the customer’s full name."),
  mobile: z
    .string()
    .trim()
    .refine(
      (value) => /^[6-9]\d{9}$/.test(value.replace(/\D/g, "").slice(-10)),
      "Enter a valid 10-digit Indian mobile number."
    ),
  email: z.string().trim().email("Enter a valid email address.").or(z.literal("")),
  address: z.string().trim().min(5, "Enter a complete street address."),
  city: z.string().trim().min(2, "Enter a city."),
  notes: z.string().trim().max(500, "Keep notes under 500 characters."),
  openingBalance: z.number().min(0, "Opening balance cannot be negative."),
});

type CustomerFormValues = z.infer<typeof customerSchema>;

export function CustomerForm({ customer }: { customer?: Customer }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isEditing = Boolean(customer);

  const existingCustomersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    queryFn: async () => {
      if (!activeBusinessId) return [];
      const raw = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return raw.map((c) => toFrontendCustomer(c));
    },
  });

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: {
      fullName: customer?.fullName ?? "",
      mobile: customer?.mobile ?? "",
      email: customer?.email ?? "",
      address: customer?.address?.line1 ?? "",
      city: customer?.city ?? "",
      notes: customer?.notes ?? "",
      openingBalance: customer?.openingBalance ?? 0,
    },
  });

  const mobile = useWatch({ control, name: "mobile" });
  const duplicate = useMemo(() => {
    const digits = mobile.replace(/\D/g, "").slice(-10);
    if (digits.length !== 10) return undefined;
    return (existingCustomersQuery.data ?? []).find(
      (candidate) =>
        candidate.id !== customer?.id &&
        candidate.mobile.replace(/\D/g, "").slice(-10) === digits
    );
  }, [customer?.id, existingCustomersQuery.data, mobile]);

  const submit = handleSubmit(async (values) => {
    if (!activeBusinessId) {
      toast({
        title: "No active business selected",
        description: "Select a business workspace before saving customer details.",
        variant: "error",
      });
      return;
    }

    try {
      const fullAddress = values.city ? `${values.address}, ${values.city}` : values.address;
      const saved =
        isEditing && customer
          ? await apiClient.customers.update(activeBusinessId, customer.id, {
              name: values.fullName,
              fullName: values.fullName,
              phone: values.mobile,
              mobile: values.mobile,
              email: values.email || undefined,
              address: fullAddress,
              notes: values.notes || undefined,
            })
          : await apiClient.customers.create(activeBusinessId, {
              name: values.fullName,
              fullName: values.fullName,
              phone: values.mobile,
              mobile: values.mobile,
              email: values.email || undefined,
              address: fullAddress,
              notes: values.notes || undefined,
            });

      await invalidatePaymentQueries(queryClient, activeBusinessId, {
        customerId: saved.id,
      });

      toast({
        title: isEditing ? "Customer updated" : "Customer added",
        description: `${values.fullName} is ready to use in invoices and orders.`,
        variant: "success",
      });
      router.push(`/customers/${saved.id}`);
    } catch (err: unknown) {
      toast({
        title: "Action failed",
        description: err instanceof Error ? err.message : "Could not save customer details.",
        variant: "error",
      });
    }
  });

  const inputDescription = (name: keyof CustomerFormValues) =>
    errors[name] ? `${name}-error` : undefined;

  return (
    <form className="space-y-5" noValidate onSubmit={submit}>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
              <UserRoundPlus aria-hidden="true" className="size-5" />
            </span>
            <div>
              <CardTitle>Customer details</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Contact and address information used across the workspace.
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="fullName" required>
              Full name
            </FieldLabel>
            <Input
              aria-describedby={inputDescription("fullName")}
              autoComplete="name"
              id="fullName"
              invalid={Boolean(errors.fullName)}
              placeholder="Rahul Sharma"
              {...register("fullName")}
            />
            {errors.fullName ? (
              <FieldError id="fullName-error">{errors.fullName.message}</FieldError>
            ) : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="mobile" required>
              Mobile number
            </FieldLabel>
            <Input
              aria-describedby={
                errors.mobile ? "mobile-error" : duplicate ? "mobile-warning" : "mobile-help"
              }
              autoComplete="tel"
              id="mobile"
              inputMode="tel"
              invalid={Boolean(errors.mobile)}
              placeholder="+91 98765 43210"
              {...register("mobile", {
                onBlur: (event) => {
                  event.target.value = formatIndianPhone(event.target.value);
                },
              })}
            />
            {errors.mobile ? (
              <FieldError id="mobile-error">{errors.mobile.message}</FieldError>
            ) : duplicate ? (
              <FieldDescription
                className="flex items-start gap-1.5 text-warning"
                id="mobile-warning"
                role="status"
              >
                <AlertTriangle aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                This number already belongs to {duplicate.fullName}. Review before saving.
              </FieldDescription>
            ) : (
              <FieldDescription id="mobile-help">
                Use the customer’s WhatsApp-enabled number where possible.
              </FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="email" optional>
              Email
            </FieldLabel>
            <Input
              aria-describedby={inputDescription("email")}
              autoComplete="email"
              id="email"
              invalid={Boolean(errors.email)}
              placeholder="rahul@example.com"
              type="email"
              {...register("email")}
            />
            {errors.email ? <FieldError id="email-error">{errors.email.message}</FieldError> : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="city" required>
              City
            </FieldLabel>
            <Input
              aria-describedby={inputDescription("city")}
              autoComplete="address-level2"
              id="city"
              invalid={Boolean(errors.city)}
              placeholder="Jaipur"
              {...register("city")}
            />
            {errors.city ? <FieldError id="city-error">{errors.city.message}</FieldError> : null}
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="address" required>
              Address
            </FieldLabel>
            <Input
              aria-describedby={inputDescription("address")}
              autoComplete="street-address"
              id="address"
              invalid={Boolean(errors.address)}
              placeholder="House or shop number, street and area"
              {...register("address")}
            />
            {errors.address ? (
              <FieldError id="address-error">{errors.address.message}</FieldError>
            ) : null}
          </Field>
          <Field>
            <FieldLabel htmlFor="openingBalance">Opening balance</FieldLabel>
            <Input
              aria-describedby={
                errors.openingBalance ? "openingBalance-error" : "openingBalance-help"
              }
              id="openingBalance"
              inputMode="decimal"
              invalid={Boolean(errors.openingBalance)}
              min="0"
              step="1"
              type="number"
              {...register("openingBalance", { valueAsNumber: true })}
            />
            {errors.openingBalance ? (
              <FieldError id="openingBalance-error">{errors.openingBalance.message}</FieldError>
            ) : (
              <FieldDescription id="openingBalance-help">
                Reference balance tracked on customer ledger via issued invoices.
              </FieldDescription>
            )}
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="notes" optional>
              Notes
            </FieldLabel>
            <Textarea
              aria-describedby={inputDescription("notes")}
              id="notes"
              invalid={Boolean(errors.notes)}
              placeholder="Preferences, delivery instructions or follow-up context"
              {...register("notes")}
            />
            {errors.notes ? <FieldError id="notes-error">{errors.notes.message}</FieldError> : null}
          </Field>
        </CardContent>
      </Card>

      <div className="sticky bottom-24 z-20 flex flex-col-reverse gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur sm:flex-row sm:justify-end lg:bottom-3">
        <Link
          className={buttonStyles({ variant: "outline" })}
          href={customer ? `/customers/${customer.id}` : "/customers"}
        >
          Cancel
        </Link>
        <Button
          isLoading={isSubmitting}
          leadingIcon={Save}
          loadingText={isEditing ? "Saving changes…" : "Adding customer…"}
          type="submit"
        >
          {isEditing ? "Save changes" : "Add customer"}
        </Button>
      </div>
    </form>
  );
}
