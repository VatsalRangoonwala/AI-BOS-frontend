"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Building2,
  Check,
  CheckCircle2,
  CircleUserRound,
  FileText,
  Gauge,
  IndianRupee,
  Package,
  PartyPopper,
  Plus,
  Rocket,
  Settings2,
  Sparkles,
  Store,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  useForm,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { z } from "zod";

import { PendingInvitationsPanel } from "@/components/settings/pending-invitations-panel";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Progress } from "@/components/ui/progress";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { readUiPreferences, saveUiPreferences } from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

const onboardingSchema = z.object({
  businessName: z.string().trim().min(2, "Enter your business name.").max(120),
  businessType: z.enum([
    "mobile_shop",
    "electronics_store",
    "grocery_store",
    "garment_store",
    "wholesaler",
    "other_retail",
  ]),
  ownerName: z.string().trim().min(2, "Enter the owner’s full name.").max(80),
  mobile: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^(?:91)?[6-9]\d{9}$|^\+?[0-9][0-9 -]{8,19}$/.test(value.replace(/\D/g, "").length >= 10 ? value : ""),
      "Enter a valid phone number."
    ),
  email: z.string().trim().min(1, "Enter the business email.").email("Enter a valid email address."),
  address: z.string().trim().max(160),
  city: z.string().trim().max(80),
  state: z.string().trim().max(80),
  pinCode: z
    .string()
    .trim()
    .refine((value) => value === "" || /^\d{6}$/.test(value), "Enter a valid 6-digit PIN code."),
  currency: z.literal("INR"),
  invoicePrefix: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(8, "Use 8 characters or fewer.")
    .regex(/^[A-Za-z0-9-]+$/, "Use only letters, numbers or a hyphen."),
  financialYear: z.string().min(1, "Choose a financial year."),
  lowStockThreshold: z
    .number()
    .int()
    .min(1, "Threshold must be at least 1.")
    .max(999, "Threshold must be below 1,000."),
  enablePaymentReminders: z.boolean(),
  enableStockAlerts: z.boolean(),
});

type OnboardingValues = z.infer<typeof onboardingSchema>;
type StepNumber = 1 | 2 | 3 | 4 | 5;

const steps: Array<{ number: StepNumber; title: string; shortTitle: string; icon: LucideIcon }> = [
  { number: 1, title: "Welcome to AI-BOS", shortTitle: "Welcome", icon: Sparkles },
  { number: 2, title: "Tell us about your business", shortTitle: "Business", icon: Building2 },
  { number: 3, title: "Choose your defaults", shortTitle: "Preferences", icon: Settings2 },
  { number: 4, title: "Add your first records", shortTitle: "First records", icon: Plus },
  { number: 5, title: "Your workspace is ready", shortTitle: "Complete", icon: PartyPopper },
];

export function OnboardingWizard() {
  const router = useRouter();
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const switchBusiness = useAuthStore((s) => s.switchBusiness);

  const [step, setStep] = useState<StepNumber>(1);
  const [savingStep, setSavingStep] = useState(false);
  const [createdProductName, setCreatedProductName] = useState<string | null>(null);
  const [createdCustomerName, setCreatedCustomerName] = useState<string | null>(null);
  const [skippedInitialSetup, setSkippedInitialSetup] = useState(false);

  const savedPrefs = readUiPreferences();

  const {
    register,
    trigger,
    getValues,
    setValue,
    formState: { errors, dirtyFields },
  } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    mode: "onTouched",
    defaultValues: {
      businessName: activeBusiness?.businessName ?? "",
      businessType: "mobile_shop",
      ownerName: user?.fullName ?? "",
      mobile: user?.mobile ?? "",
      email: user?.email ?? "",
      address: "",
      city: "",
      state: "",
      pinCode: "",
      currency: "INR",
      invoicePrefix: "INV-",
      financialYear: savedPrefs.financialYear,
      lowStockThreshold: savedPrefs.lowStockThreshold,
      enablePaymentReminders: true,
      enableStockAlerts: true,
    },
  });

  useEffect(() => {
    if (user) {
      if (!dirtyFields.ownerName && user.fullName) setValue("ownerName", user.fullName);
      if (!dirtyFields.email && user.email) setValue("email", user.email);
      if (!dirtyFields.mobile && user.mobile) setValue("mobile", user.mobile);
    }
    if (activeBusiness && !dirtyFields.businessName && activeBusiness.businessName) {
      setValue("businessName", activeBusiness.businessName);
    }
  }, [user, activeBusiness, dirtyFields, setValue]);

  useEffect(() => {
    let mounted = true;
    if (!activeBusinessId) return;

    Promise.allSettled([
      apiClient.businesses.get(activeBusinessId),
      apiClient.notificationPreferences.get(activeBusinessId),
    ]).then(([bizResult, notifResult]) => {
      if (!mounted) return;
      if (bizResult.status === "fulfilled") {
        const biz = bizResult.value;
        if (!dirtyFields.businessName) setValue("businessName", biz.name);
        if (!dirtyFields.mobile && biz.phone) setValue("mobile", biz.phone);
        if (!dirtyFields.address && biz.address) setValue("address", biz.address);
        if (!dirtyFields.invoicePrefix && biz.invoicePrefix) {
          setValue("invoicePrefix", biz.invoicePrefix);
        }
      }
      if (notifResult.status === "fulfilled") {
        setValue("enablePaymentReminders", notifResult.value.paymentRemindersEnabled);
        setValue("enableStockAlerts", notifResult.value.stockAlertsEnabled);
      }
    });

    return () => {
      mounted = false;
    };
  }, [activeBusinessId, dirtyFields, setValue]);

  const currentStep = steps[step - 1];
  const progressValue = (step / steps.length) * 100;

  async function saveBusinessStep(): Promise<boolean> {
    const valid = await trigger([
      "businessName",
      "businessType",
      "ownerName",
      "mobile",
      "email",
      "address",
      "city",
      "state",
      "pinCode",
    ]);
    if (!valid) return false;

    const values = getValues();
    const combinedAddress = [values.address, values.city, values.state, values.pinCode]
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ");

    setSavingStep(true);
    try {
      if (user && values.ownerName.trim() !== user.fullName) {
        await apiClient.auth.updateProfile({
          fullName: values.ownerName.trim(),
          mobile: values.mobile.trim() ? values.mobile.trim() : null,
        });
      }

      if (activeBusinessId) {
        await apiClient.businesses.update(activeBusinessId, {
          name: values.businessName.trim(),
          phone: values.mobile.trim() || undefined,
          address: combinedAddress || undefined,
          invoicePrefix: values.invoicePrefix.trim(),
        });
      } else {
        const created = await apiClient.businesses.create({
          name: values.businessName.trim(),
          phone: values.mobile.trim() || undefined,
          address: combinedAddress || undefined,
          currency: "INR",
          invoicePrefix: values.invoicePrefix.trim(),
        });
        await refreshProfile();
        switchBusiness(created.id);
      }
      return true;
    } catch (error) {
      toast({
        title: "Could not save business details",
        description:
          error instanceof Error ? error.message : "Please verify your details and try again.",
        variant: "error",
      });
      return false;
    } finally {
      setSavingStep(false);
    }
  }

  async function savePreferencesStep(): Promise<boolean> {
    const valid = await trigger([
      "currency",
      "invoicePrefix",
      "financialYear",
      "lowStockThreshold",
      "enablePaymentReminders",
      "enableStockAlerts",
    ]);
    if (!valid) return false;

    const values = getValues();
    setSavingStep(true);
    try {
      saveUiPreferences({
        financialYear: values.financialYear,
        lowStockThreshold: values.lowStockThreshold,
      });

      if (activeBusinessId) {
        await Promise.all([
          apiClient.businesses.update(activeBusinessId, {
            invoicePrefix: values.invoicePrefix.trim(),
          }),
          apiClient.notificationPreferences.update(activeBusinessId, {
            paymentRemindersEnabled: values.enablePaymentReminders,
            stockAlertsEnabled: values.enableStockAlerts,
          }),
        ]);
      }
      return true;
    } catch (error) {
      toast({
        title: "Could not save preferences",
        description:
          error instanceof Error ? error.message : "Please review your workspace defaults and retry.",
        variant: "error",
      });
      return false;
    } finally {
      setSavingStep(false);
    }
  }

  async function goNext() {
    if (step === 2) {
      const ok = await saveBusinessStep();
      if (!ok) return;
    }
    if (step === 3) {
      const ok = await savePreferencesStep();
      if (!ok) return;
    }
    if (step === 4) {
      await refreshProfile();
    }
    if (step < 5) {
      setStep((step + 1) as StepNumber);
    }
  }

  function goBack() {
    if (step > 1) setStep((step - 1) as StepNumber);
  }

  const values = getValues();

  return (
    <div className="mx-auto w-full max-w-4xl">
      <div className="mb-6 rounded-2xl border border-border bg-card/90 p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
              Step {step} of {steps.length} · {currentStep.shortTitle}
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">
              {currentStep.title}
            </h1>
          </div>
          <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold tabular-nums text-primary">
            {Math.round(progressValue)}% ready
          </span>
        </div>

        <Progress aria-label="Setup progress" className="mt-4" value={progressValue} />

        <ol className="mt-4 grid grid-cols-5 gap-2" aria-label="Onboarding steps">
          {steps.map((item) => {
            const done = item.number < step;
            const active = item.number === step;
            const StepIcon = done ? Check : item.icon;
            return (
              <li
                key={item.number}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs font-medium",
                  active
                    ? "border-primary/40 bg-primary-soft/60 text-primary"
                    : done
                      ? "border-success/25 bg-success-soft/50 text-success"
                      : "border-border bg-background/60 text-muted-foreground"
                )}
              >
                <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-card">
                  <StepIcon className="size-3.5" aria-hidden="true" />
                </span>
                <span className="hidden truncate sm:inline">{item.shortTitle}</span>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
        <div className="p-6 sm:p-8 lg:p-10">
          {step === 1 ? (
            <div className="space-y-6">
              <PendingInvitationsPanel
                onAccepted={() => {
                  router.push("/dashboard");
                }}
              />
              <WelcomeStep />
            </div>
          ) : null}
          {step === 2 ? <BusinessDetailsStep register={register} errors={errors} /> : null}
          {step === 3 ? <PreferencesStep register={register} errors={errors} /> : null}
          {step === 4 ? (
            <InitialSetupStep
              businessId={activeBusinessId}
              lowStockThreshold={values.lowStockThreshold || 10}
              createdProductName={createdProductName}
              createdCustomerName={createdCustomerName}
              skipped={skippedInitialSetup}
              onProductCreated={(name) => {
                setCreatedProductName(name);
                setSkippedInitialSetup(false);
              }}
              onCustomerCreated={(name) => {
                setCreatedCustomerName(name);
                setSkippedInitialSetup(false);
              }}
              onSkip={() => {
                setSkippedInitialSetup(true);
                setStep(5);
              }}
            />
          ) : null}
          {step === 5 ? (
            <CompletionStep
              values={values}
              createdProductName={createdProductName}
              createdCustomerName={createdCustomerName}
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-6 py-4 sm:px-8">
          <div>
            {step > 1 && step < 5 ? (
              <Button leadingIcon={ArrowLeft} type="button" variant="outline" onClick={goBack}>
                Back
              </Button>
            ) : step === 1 ? (
              <Button asChild variant="ghost">
                <Link href="/dashboard">Skip setup for now</Link>
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            {step < 5 ? (
              <Button
                trailingIcon={ArrowRight}
                type="button"
                isLoading={savingStep}
                loadingText="Saving…"
                onClick={goNext}
              >
                {step === 1
                  ? "Get started"
                  : step === 4
                    ? "Finish setup"
                    : "Save & continue"}
              </Button>
            ) : (
              <Button asChild leadingIcon={Rocket}>
                <Link href="/dashboard" onClick={() => void refreshProfile()}>
                  Open dashboard
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function WelcomeStep() {
  return (
    <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
      <div>
        <span className="inline-flex items-center gap-2 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
          <Sparkles className="size-3.5" aria-hidden="true" />
          2-minute guided setup
        </span>
        <h2 className="mt-4 text-2xl font-bold tracking-tight sm:text-3xl">
          Set up your shop in minutes, not days.
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          AI-BOS stores your real business profile, invoice numbering defaults, stock alerts,
          and optional starter records directly in your workspace.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Store, title: "Business details", body: "Name, address & invoice numbering." },
            { icon: Settings2, title: "Smart defaults", body: "Reminders and stock alerts." },
            { icon: Package, title: "Starter records", body: "Add your first product or customer." },
          ].map((item) => (
            <div key={item.title} className="rounded-2xl border border-border bg-background/70 p-4">
              <item.icon className="size-5 text-primary" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold">{item.title}</p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-muted/40 p-5">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-muted-foreground">
          What your workspace includes
        </p>
        <ul className="mt-4 space-y-3 text-sm">
          {[
            "Customer credit tracking and due alerts",
            "Inventory monitoring with reorder points",
            "Order-to-invoice-to-payment workflow",
            "PDF invoices backed by object storage",
          ].map((point) => (
            <li key={point} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

interface StepFormProps {
  register: UseFormRegister<OnboardingValues>;
  errors: FieldErrors<OnboardingValues>;
}

function BusinessDetailsStep({ register, errors }: StepFormProps) {
  return (
    <div className="space-y-5">
      <StepIntro
        icon={Building2}
        title="Shop or company details"
        description="These details appear on invoices and customer receipts."
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="ob-business" required>
            Business name
          </FieldLabel>
          <Input id="ob-business" invalid={Boolean(errors.businessName)} {...register("businessName")} />
          {errors.businessName ? <FieldError>{errors.businessName.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-type" required>
            Business type
          </FieldLabel>
          <NativeSelect id="ob-type" {...register("businessType")}>
            <option value="mobile_shop">Mobile &amp; Accessories Shop</option>
            <option value="electronics_store">Electronics &amp; Appliances</option>
            <option value="grocery_store">Grocery &amp; Kirana</option>
            <option value="garment_store">Garments &amp; Footwear</option>
            <option value="wholesaler">Wholesale &amp; Distribution</option>
            <option value="other_retail">Other Retail / Service</option>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-owner" required>
            Owner full name
          </FieldLabel>
          <Input id="ob-owner" invalid={Boolean(errors.ownerName)} {...register("ownerName")} />
          {errors.ownerName ? <FieldError>{errors.ownerName.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-mobile" optional>
            Mobile number
          </FieldLabel>
          <Input id="ob-mobile" placeholder="+91 9876543210" invalid={Boolean(errors.mobile)} {...register("mobile")} />
          {errors.mobile ? <FieldError>{errors.mobile.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-email" required>
            Business email
          </FieldLabel>
          <Input id="ob-email" type="email" invalid={Boolean(errors.email)} {...register("email")} />
          {errors.email ? <FieldError>{errors.email.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-address" optional>
            Shop address
          </FieldLabel>
          <Input id="ob-address" placeholder="Street, area or market name" invalid={Boolean(errors.address)} {...register("address")} />
          {errors.address ? <FieldError>{errors.address.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-city" optional>
            City
          </FieldLabel>
          <Input id="ob-city" invalid={Boolean(errors.city)} {...register("city")} />
          {errors.city ? <FieldError>{errors.city.message}</FieldError> : null}
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field>
            <FieldLabel htmlFor="ob-state" optional>
              State
            </FieldLabel>
            <NativeSelect id="ob-state" {...register("state")}>
              <option value="">Select state</option>
              <option value="Rajasthan">Rajasthan</option>
              <option value="Maharashtra">Maharashtra</option>
              <option value="Gujarat">Gujarat</option>
              <option value="Delhi">Delhi</option>
              <option value="Karnataka">Karnataka</option>
              <option value="Uttar Pradesh">Uttar Pradesh</option>
              <option value="Other">Other state / UT</option>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="ob-pin" optional>
              PIN code
            </FieldLabel>
            <Input id="ob-pin" inputMode="numeric" invalid={Boolean(errors.pinCode)} {...register("pinCode")} />
            {errors.pinCode ? <FieldError>{errors.pinCode.message}</FieldError> : null}
          </Field>
        </div>
      </div>
    </div>
  );
}

function PreferencesStep({ register, errors }: StepFormProps) {
  return (
    <div className="space-y-6">
      <StepIntro
        icon={Settings2}
        title="Currency, invoice prefix and alerts"
        description="You can adjust any of these later in Business or Notification Settings."
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel htmlFor="ob-currency">Currency</FieldLabel>
          <NativeSelect id="ob-currency" disabled {...register("currency")}>
            <option value="INR">Indian Rupee (₹ INR)</option>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-prefix" required>
            Invoice number prefix
          </FieldLabel>
          <Input id="ob-prefix" invalid={Boolean(errors.invoicePrefix)} {...register("invoicePrefix")} />
          {errors.invoicePrefix ? <FieldError>{errors.invoicePrefix.message}</FieldError> : null}
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-fy" required>
            Financial year
          </FieldLabel>
          <NativeSelect id="ob-fy" {...register("financialYear")}>
            <option value="2026-2027">2026–2027 (Apr–Mar)</option>
            <option value="2025-2026">2025–2026 (Apr–Mar)</option>
          </NativeSelect>
        </Field>
        <Field>
          <FieldLabel htmlFor="ob-stock" required>
            Default low-stock threshold
          </FieldLabel>
          <Input
            id="ob-stock"
            type="number"
            inputMode="numeric"
            invalid={Boolean(errors.lowStockThreshold)}
            {...register("lowStockThreshold", { valueAsNumber: true })}
          />
          {errors.lowStockThreshold ? <FieldError>{errors.lowStockThreshold.message}</FieldError> : null}
        </Field>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <PreferenceToggle
          id="ob-reminders"
          icon={BellRing}
          title="Overdue payment reminders"
          description="Enable payment reminder alerts when invoices pass their due date."
          registration={register("enablePaymentReminders")}
        />
        <PreferenceToggle
          id="ob-alerts"
          icon={Gauge}
          title="Low-stock reorder alerts"
          description="Highlight products when stock falls to the reorder threshold."
          registration={register("enableStockAlerts")}
        />
      </div>
    </div>
  );
}

function InitialSetupStep({
  businessId,
  lowStockThreshold,
  createdProductName,
  createdCustomerName,
  skipped,
  onProductCreated,
  onCustomerCreated,
  onSkip,
}: {
  businessId: string | null;
  lowStockThreshold: number;
  createdProductName: string | null;
  createdCustomerName: string | null;
  skipped: boolean;
  onProductCreated: (name: string) => void;
  onCustomerCreated: (name: string) => void;
  onSkip: () => void;
}) {
  const { toast } = useToast();

  const [productName, setProductName] = useState("");
  const [productSku, setProductSku] = useState("");
  const [productPrice, setProductPrice] = useState("");
  const [productStock, setProductStock] = useState("10");
  const [creatingProduct, setCreatingProduct] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  async function handleCreateProduct(event: React.FormEvent) {
    event.preventDefault();
    if (!businessId) return;

    const trimmedName = productName.trim();
    const trimmedSku = productSku.trim();
    const numericPrice = Number(productPrice);
    const numericStock = Number(productStock || "0");

    if (trimmedName.length < 2 || !trimmedSku || !Number.isFinite(numericPrice) || numericPrice < 0) {
      toast({
        title: "Check product fields",
        description: "Enter a product name, SKU, and valid price.",
        variant: "error",
      });
      return;
    }

    setCreatingProduct(true);
    try {
      const created = await apiClient.products.create(businessId, {
        name: trimmedName,
        sku: trimmedSku,
        salePriceMinor: Math.round(numericPrice * 100),
        costPriceMinor: 0,
        initialStock: Number.isFinite(numericStock) && numericStock >= 0 ? Math.floor(numericStock) : 0,
        reorderLevel: lowStockThreshold,
      });
      onProductCreated(created.name);
      toast({
        title: "Product created",
        description: `${created.name} is now in your live product catalog.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Unable to create product",
        description:
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Please verify the product details.",
        variant: "error",
      });
    } finally {
      setCreatingProduct(false);
    }
  }

  async function handleCreateCustomer(event: React.FormEvent) {
    event.preventDefault();
    if (!businessId) return;

    const trimmedName = customerName.trim();
    if (trimmedName.length < 2) {
      toast({
        title: "Enter customer name",
        description: "Customer name must be at least 2 characters.",
        variant: "error",
      });
      return;
    }

    setCreatingCustomer(true);
    try {
      const created = await apiClient.customers.create(businessId, {
        name: trimmedName,
        phone: customerPhone.trim() || undefined,
      });
      onCustomerCreated(created.name);
      toast({
        title: "Customer created",
        description: `${created.name} has been added to your workspace.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Unable to create customer",
        description: error instanceof Error ? error.message : "Please verify customer details.",
        variant: "error",
      });
    } finally {
      setCreatingCustomer(false);
    }
  }

  return (
    <div className="space-y-6">
      <StepIntro
        icon={Plus}
        title="Add your first real records (optional)"
        description="Save your first product and customer directly into your workspace, or skip for now and add them later."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div
          className={cn(
            "flex flex-col justify-between rounded-2xl border p-5",
            createdProductName ? "border-success/35 bg-success-soft/35" : "border-border bg-background/60"
          )}
        >
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                <Package className="size-5" aria-hidden="true" />
              </span>
              <p className="font-semibold">Add first product</p>
            </div>
            {createdProductName ? (
              <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-success">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Saved: {createdProductName}
              </p>
            ) : (
              <form onSubmit={handleCreateProduct} className="mt-4 space-y-3">
                <Input
                  placeholder="Product name"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                />
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    placeholder="SKU"
                    value={productSku}
                    onChange={(e) => setProductSku(e.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    placeholder="Price ₹"
                    value={productPrice}
                    onChange={(e) => setProductPrice(e.target.value)}
                  />
                  <Input
                    type="number"
                    min="0"
                    placeholder="Stock"
                    value={productStock}
                    onChange={(e) => setProductStock(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  isLoading={creatingProduct}
                  loadingText="Saving…"
                  disabled={!businessId}
                >
                  Save product
                </Button>
              </form>
            )}
          </div>
        </div>

        <div
          className={cn(
            "flex flex-col justify-between rounded-2xl border p-5",
            createdCustomerName ? "border-success/35 bg-success-soft/35" : "border-border bg-background/60"
          )}
        >
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-primary-soft text-primary">
                <UserPlus className="size-5" aria-hidden="true" />
              </span>
              <p className="font-semibold">Add first customer</p>
            </div>
            {createdCustomerName ? (
              <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-success">
                <CheckCircle2 className="size-4" aria-hidden="true" />
                Saved: {createdCustomerName}
              </p>
            ) : (
              <form onSubmit={handleCreateCustomer} className="mt-4 space-y-3">
                <Input
                  placeholder="Customer or shop name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                />
                <Input
                  placeholder="Mobile (optional)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  isLoading={creatingCustomer}
                  loadingText="Saving…"
                  disabled={!businessId}
                >
                  Save customer
                </Button>
              </form>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/35 p-4 text-xs text-muted-foreground">
        <span>
          {skipped
            ? "Skipped starter records. Click Finish setup to review."
            : "Prefer to import or create records directly from Products or Customers?"}
        </span>
        <Button size="sm" type="button" variant="ghost" onClick={onSkip}>
          Skip this step for now
        </Button>
      </div>
    </div>
  );
}

function CompletionStep({
  values,
  createdProductName,
  createdCustomerName,
}: {
  values: OnboardingValues;
  createdProductName: string | null;
  createdCustomerName: string | null;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-4">
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-success-soft text-success">
          <PartyPopper className="size-7" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {values.businessName || "Your business"} is ready to run.
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Your workspace settings are saved. Start creating orders, invoices, or tracking stock right away.
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: CircleUserRound, label: "Owner", value: values.ownerName || "—" },
          { icon: FileText, label: "Invoice prefix", value: `${values.invoicePrefix || "INV-"}0001` },
          { icon: IndianRupee, label: "Currency", value: `${values.currency} · ${values.financialYear}` },
          {
            icon: Users,
            label: "Starter records",
            value:
              [createdProductName, createdCustomerName].filter(Boolean).join(", ") ||
              "Ready to add in dashboard",
          },
        ].map((item) => (
          <div key={item.label} className="rounded-2xl border border-border bg-background/70 p-4">
            <item.icon className="size-4 text-primary" aria-hidden="true" />
            <p className="mt-2 text-xs text-muted-foreground">{item.label}</p>
            <p className="mt-1 truncate text-sm font-semibold">{item.value}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function StepIntro({ icon: StepIcon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
        <StepIcon className="size-5" aria-hidden="true" />
      </span>
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

function PreferenceToggle({
  id,
  icon: ToggleIcon,
  title,
  description,
  registration,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  description: string;
  registration: ReturnType<UseFormRegister<OnboardingValues>>;
}) {
  return (
    <label
      htmlFor={id}
      className="flex cursor-pointer items-start gap-3 rounded-2xl border border-border bg-background/70 p-4 hover:bg-muted/40"
    >
      <Checkbox id={id} className="mt-0.5" {...registration} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <ToggleIcon className="size-4 text-primary" aria-hidden="true" />
          {title}
        </span>
        <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
      </span>
    </label>
  );
}
