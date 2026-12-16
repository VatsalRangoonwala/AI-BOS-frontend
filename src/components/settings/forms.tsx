"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  LogOut,
  MonitorSmartphone,
  Moon,
  Save,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  NativeSelect,
  Textarea,
} from "@/components/ui";
import { ApiError, apiClient, type SessionItem } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import {
  DEFAULT_UI_PREFERENCES,
  readUiPreferences,
  saveUiPreferences,
  type UiPreferences,
} from "@/lib/ui-preferences";
import { cn } from "@/lib/utils";

const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name").max(120),
  email: z.email("Enter a valid email"),
  mobile: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^(\+?[0-9][0-9 -]{8,19})$/.test(value),
      "Enter a valid phone number"
    ),
  language: z.string(),
  timeZone: z.string(),
});

type ProfileValues = z.infer<typeof profileSchema>;

function FieldRow({
  label,
  error,
  children,
  description,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <label className="grid gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {description ? (
        <span className="text-xs leading-5 text-muted-foreground">{description}</span>
      ) : null}
      {error ? (
        <span className="text-xs font-medium text-danger" role="alert">
          {error}
        </span>
      ) : null}
    </label>
  );
}

function initialsForUser(name: string, email: string): string {
  const source = name.trim() || email.trim();
  if (!source) return "?";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileForm({ defaults }: { defaults: ProfileValues }) {
  const { toast } = useToast();
  const setUser = useAuthStore((s) => s.setUser);
  const savedPrefs = readUiPreferences();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      ...defaults,
      language: defaults.language || savedPrefs.language,
      timeZone: defaults.timeZone || savedPrefs.timeZone,
    },
  });

  const submit = handleSubmit(async (values) => {
    try {
      const updatedUser = await apiClient.auth.updateProfile({
        fullName: values.fullName.trim(),
        mobile: values.mobile.trim() ? values.mobile.trim() : null,
      });
      setUser(updatedUser);
      saveUiPreferences({
        language: values.language,
        timeZone: values.timeZone,
      });
      toast({
        title: "Profile saved",
        description: "Your account profile has been updated.",
        variant: "success",
      });
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors) {
        for (const [field, msg] of Object.entries(error.fieldErrors)) {
          if (field === "fullName" || field === "mobile") {
            setError(field, { message: msg });
          }
        }
      }
      toast({
        title: "Could not update profile",
        description: error instanceof Error ? error.message : "Please review your profile details and retry.",
        variant: "error",
      });
    }
  });

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 place-items-center rounded-2xl bg-primary-soft text-lg font-bold text-primary">
          {initialsForUser(defaults.fullName, defaults.email)}
        </span>
        <div>
          <p className="text-sm font-semibold">{defaults.fullName || defaults.email}</p>
          <p className="text-xs text-muted-foreground">{defaults.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FieldRow label="Full name" error={errors.fullName?.message}>
          <Input {...register("fullName")} aria-invalid={Boolean(errors.fullName)} />
        </FieldRow>
        <FieldRow
          label="Email"
          error={errors.email?.message}
          description="Sign-in email cannot be changed from profile settings."
        >
          <Input type="email" readOnly disabled {...register("email")} />
        </FieldRow>
        <FieldRow label="Mobile number" error={errors.mobile?.message}>
          <Input
            placeholder="+91 9876543210"
            {...register("mobile")}
            aria-invalid={Boolean(errors.mobile)}
          />
        </FieldRow>
        <FieldRow label="Preferred language">
          <NativeSelect {...register("language")}>
            <option>English</option>
            <option>Hindi</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="Time zone">
          <NativeSelect {...register("timeZone")}>
            <option value="Asia/Kolkata">India Standard Time (IST)</option>
          </NativeSelect>
        </FieldRow>
      </div>

      <Button type="submit" isLoading={isSubmitting} loadingText="Saving profile…">
        <Save className="size-4" />
        Save changes
      </Button>
    </form>
  );
}

const businessSchema = z.object({
  name: z.string().trim().min(2, "Business name is required"),
  type: z.string().min(1),
  mobile: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || value.length >= 10,
      "Enter a valid phone number"
    ),
  email: z.string().trim().refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email"),
  address: z.string().trim().refine((value) => value === "" || value.length >= 5, "Enter the business address"),
  city: z.string().trim(),
  state: z.string().trim(),
  pin: z.string().trim().refine((value) => value === "" || /^\d{6}$/.test(value), "PIN code must be 6 digits"),
  taxId: z.string().optional(),
  prefix: z.string().trim().min(2, "Invoice prefix must be at least 2 characters").max(8),
  currency: z.string(),
  year: z.string(),
  paymentTerms: z.number().min(0).max(90),
});

type BusinessValues = z.infer<typeof businessSchema>;

export function BusinessForm({
  defaults,
  businessId,
  readOnly = false,
  userRole,
  onSave,
}: {
  defaults: BusinessValues;
  businessId?: string;
  readOnly?: boolean;
  userRole?: string;
  onSave?: (values: BusinessValues) => void;
}) {
  const { toast } = useToast();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<BusinessValues>({
    resolver: zodResolver(businessSchema),
    defaultValues: defaults,
  });

  const submit = handleSubmit(async (values) => {
    if (readOnly) {
      return;
    }
    if (!businessId) {
      toast({
        title: "No active business selected",
        description: "Select a business workspace before saving business settings.",
        variant: "error",
      });
      return;
    }

    const addressParts = [values.address, values.city, values.state, values.pin]
      .map((part) => part.trim())
      .filter(Boolean);

    try {
      await apiClient.businesses.update(businessId, {
        name: values.name.trim(),
        phone: values.mobile.trim() || undefined,
        address: addressParts.length > 0 ? addressParts.join(", ") : undefined,
        invoicePrefix: values.prefix.trim(),
      });
      toast({
        title: "Business profile updated",
        description: "Your business details and invoice prefix are now synced with the backend.",
        variant: "success",
      });
      onSave?.(values);
    } catch (err) {
      toast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Could not update business profile.",
        variant: "error",
      });
    }
  });

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {readOnly && businessId ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft/40 px-4 py-3 text-xs text-muted-foreground">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="font-semibold text-foreground">
              View-only access ({userRole ?? "staff"})
            </p>
            <p className="mt-0.5">
              Only the business owner can update workspace profile and invoice prefix settings.
            </p>
          </div>
        </div>
      ) : null}

      <fieldset disabled={readOnly} className="space-y-6 disabled:opacity-80">
        <div className="grid gap-4 sm:grid-cols-2">
        <FieldRow label="Business name" error={errors.name?.message}>
          <Input {...register("name")} aria-invalid={Boolean(errors.name)} />
        </FieldRow>
        <FieldRow label="Business category">
          <NativeSelect {...register("type")}>
            <option value="retail">Retail &amp; electronics</option>
            <option value="wholesale">Wholesale trade</option>
            <option value="services">Local services</option>
            <option value="food">Grocery &amp; food</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="Business phone" error={errors.mobile?.message}>
          <Input placeholder="+91 9876543210" {...register("mobile")} />
        </FieldRow>
        <FieldRow label="Business email (optional)" error={errors.email?.message}>
          <Input type="email" placeholder="billing@company.com" {...register("email")} />
        </FieldRow>
        <div className="sm:col-span-2">
          <FieldRow label="Registered / street address" error={errors.address?.message}>
            <Textarea rows={2} {...register("address")} />
          </FieldRow>
        </div>
        <FieldRow label="City" error={errors.city?.message}>
          <Input {...register("city")} />
        </FieldRow>
        <FieldRow label="State" error={errors.state?.message}>
          <Input {...register("state")} />
        </FieldRow>
        <FieldRow label="PIN code" error={errors.pin?.message}>
          <Input inputMode="numeric" {...register("pin")} />
        </FieldRow>
        <FieldRow
          label="Tax identification"
          description="Optional display note; no statutory GST return filing is applied."
        >
          <Input {...register("taxId")} />
        </FieldRow>
      </div>

      <div className="border-t border-border pt-6">
        <h3 className="mb-4 font-semibold">Invoice defaults</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <FieldRow label="Invoice prefix" error={errors.prefix?.message}>
            <Input {...register("prefix")} />
          </FieldRow>
          <FieldRow label="Currency">
            <NativeSelect {...register("currency")} disabled>
              <option value="INR">INR — Indian Rupee</option>
            </NativeSelect>
          </FieldRow>
          <FieldRow label="Financial year">
            <NativeSelect {...register("year")}>
              <option>2026-27</option>
              <option>2025-26</option>
            </NativeSelect>
          </FieldRow>
          <FieldRow label="Default payment terms (days)" error={errors.paymentTerms?.message}>
            <Input
              type="number"
              {...register("paymentTerms", { valueAsNumber: true })}
            />
          </FieldRow>
        </div>
      </div>
      </fieldset>

      {!readOnly ? (
        <Button type="submit" isLoading={isSubmitting} loadingText="Saving business…" disabled={!businessId}>
          <Save className="size-4" />
          Save business
        </Button>
      ) : null}
    </form>
  );
}

const securitySchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password."),
    newPassword: z
      .string()
      .min(8, "Use at least 8 characters.")
      .regex(/[A-Z]/, "Add at least one uppercase letter.")
      .regex(/[a-z]/, "Add at least one lowercase letter.")
      .regex(/\d/, "Add at least one number.")
      .regex(/[^A-Za-z0-9]/, "Add at least one symbol."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  })
  .refine((values) => values.currentPassword !== values.newPassword, {
    path: ["newPassword"],
    message: "Choose a password different from your current password.",
  });

type SecurityValues = z.infer<typeof securitySchema>;

function formatSessionTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(parsed);
}

export function SecurityPanel() {
  const { toast } = useToast();
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNext, setShowNext] = useState(false);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SecurityValues>({
    resolver: zodResolver(securitySchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });

  const loadSessions = useCallback(async () => {
    setLoadingSessions(true);
    setSessionsError(null);
    try {
      const response = await apiClient.auth.listSessions();
      setSessions(response.sessions);
    } catch (error) {
      setSessionsError(
        error instanceof Error ? error.message : "Could not load active sessions."
      );
    } finally {
      setLoadingSessions(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadSessions());
  }, [loadSessions]);

  const submitPassword = handleSubmit(async (values) => {
    try {
      await apiClient.auth.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      reset();
      toast({
        title: "Password updated",
        description: "Your password was changed and other sessions were signed out.",
        variant: "success",
      });
      void loadSessions();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setError("currentPassword", { message: error.message });
      }
      toast({
        title: "Password update failed",
        description: error instanceof Error ? error.message : "Unable to update password.",
        variant: "error",
      });
    }
  });

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      await apiClient.auth.revokeSession(sessionId);
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
      toast({
        title: "Session signed out",
        description: "The selected session token has been revoked.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Unable to revoke session",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOtherSessions = async () => {
    setRevokingOthers(true);
    try {
      const result = await apiClient.auth.revokeOtherSessions();
      await loadSessions();
      toast({
        title: "Other sessions signed out",
        description:
          result.revokedCount === 0
            ? "No other active sessions were found."
            : `${result.revokedCount} other active session${result.revokedCount === 1 ? "" : "s"} revoked.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Unable to sign out other devices",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setRevokingOthers(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={submitPassword} className="grid max-w-md gap-4" noValidate>
            <FieldRow label="Current password" error={errors.currentPassword?.message}>
              <div className="relative">
                <Input
                  type={showCurrent ? "text" : "password"}
                  autoComplete="current-password"
                  className="pr-11"
                  aria-invalid={Boolean(errors.currentPassword)}
                  {...register("currentPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowCurrent((v) => !v)}
                  aria-label="Toggle current password"
                  className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                >
                  {showCurrent ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FieldRow>

            <FieldRow
              label="New password"
              error={errors.newPassword?.message}
              description="At least 8 characters including uppercase, lowercase, number, and symbol."
            >
              <div className="relative">
                <Input
                  type={showNext ? "text" : "password"}
                  autoComplete="new-password"
                  className="pr-11"
                  aria-invalid={Boolean(errors.newPassword)}
                  {...register("newPassword")}
                />
                <button
                  type="button"
                  onClick={() => setShowNext((v) => !v)}
                  aria-label="Toggle new password"
                  className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                >
                  {showNext ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </FieldRow>

            <FieldRow label="Confirm new password" error={errors.confirmPassword?.message}>
              <Input
                type="password"
                autoComplete="new-password"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
            </FieldRow>

            <Button type="submit" isLoading={isSubmitting} loadingText="Updating password…">
              <LockKeyhole className="size-4" />
              Update password
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active sessions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {loadingSessions ? (
            <div className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin text-primary" />
              <span>Loading active sessions…</span>
            </div>
          ) : sessionsError ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-soft/40 p-4 text-sm">
              <div className="flex items-center gap-2 text-danger">
                <AlertCircle className="size-4 shrink-0" />
                <span>{sessionsError}</span>
              </div>
              <Button size="sm" variant="outline" onClick={() => void loadSessions()}>
                Retry
              </Button>
            </div>
          ) : sessions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground">
              No active refresh sessions recorded for this account.
            </p>
          ) : (
            sessions.map((session) => (
              <div
                key={session.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border p-3.5"
              >
                <div className="flex items-start gap-3">
                  <MonitorSmartphone className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold">
                        {session.deviceInfo || "Signed-in browser or client"}
                      </p>
                      {session.isCurrent ? <Badge variant="success">Current session</Badge> : null}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      IP {session.ipAddress || "Unknown"} · Last active{" "}
                      {formatSessionTimestamp(session.lastSeenAt)}
                    </p>
                  </div>
                </div>
                {!session.isCurrent ? (
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={revokingId === session.id}
                    loadingText="Revoking…"
                    onClick={() => void handleRevokeSession(session.id)}
                  >
                    Revoke
                  </Button>
                ) : null}
              </div>
            ))
          )}

          <div className="pt-2">
            <Button
              variant="outline"
              isLoading={revokingOthers}
              loadingText="Signing out other devices…"
              disabled={loadingSessions || sessions.every((s) => s.isCurrent)}
              onClick={() => void handleRevokeOtherSessions()}
            >
              <LogOut className="size-4" />
              Sign out other devices
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function PreferencesPanel() {
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const [prefs, setPrefs] = useState<UiPreferences>(DEFAULT_UI_PREFERENCES);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setPrefs(readUiPreferences());
    });
  }, []);

  const handleSavePreferences = () => {
    saveUiPreferences(prefs);
    toast({
      title: "Preferences saved",
      description: "Your workspace display and AI response preferences were saved.",
      variant: "success",
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-3 text-sm font-semibold">Theme</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { id: "light" as const, title: "Light mode", icon: Sun },
            { id: "dark" as const, title: "Dark mode", icon: Moon },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTheme(item.id)}
              className={cn(
                "flex min-h-14 items-center justify-between rounded-2xl border p-4 text-left transition-colors",
                theme === item.id
                  ? "border-primary bg-primary-soft/60"
                  : "border-border hover:bg-muted/60"
              )}
            >
              <span className="flex items-center gap-3 text-sm font-semibold">
                <item.icon className="size-4 text-primary" />
                {item.title}
              </span>
              {theme === item.id ? <Check className="size-4 text-primary" /> : null}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <FieldRow label="Date format">
          <NativeSelect
            value={prefs.dateFormat}
            onChange={(event) =>
              setPrefs((current) => ({
                ...current,
                dateFormat: event.target.value as UiPreferences["dateFormat"],
              }))
            }
          >
            <option value="DD MMM YYYY">DD MMM YYYY (04 Aug 2026)</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="Number format">
          <NativeSelect
            value={prefs.numberFormat}
            onChange={(event) =>
              setPrefs((current) => ({
                ...current,
                numberFormat: event.target.value as UiPreferences["numberFormat"],
              }))
            }
          >
            <option value="en-IN">Indian (1,24,800)</option>
            <option value="en-US">International (124,800)</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="Tax display mode">
          <NativeSelect
            value={prefs.gstDisplayMode}
            onChange={(event) =>
              setPrefs((current) => ({
                ...current,
                gstDisplayMode: event.target.value as UiPreferences["gstDisplayMode"],
              }))
            }
          >
            <option value="summary_only">Show tax breakdown lines (summary only)</option>
            <option value="hidden">Hide tax breakdown columns</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="Default table page size">
          <NativeSelect
            value={String(prefs.defaultPageSize)}
            onChange={(event) =>
              setPrefs((current) => ({
                ...current,
                defaultPageSize: Number(event.target.value) as UiPreferences["defaultPageSize"],
              }))
            }
          >
            <option value="10">10 rows</option>
            <option value="25">25 rows</option>
            <option value="50">50 rows</option>
          </NativeSelect>
        </FieldRow>
        <FieldRow label="AI assistant response detail">
          <NativeSelect
            value={prefs.aiVerbosity}
            onChange={(event) =>
              setPrefs((current) => ({
                ...current,
                aiVerbosity: event.target.value as UiPreferences["aiVerbosity"],
              }))
            }
          >
            <option value="concise">Concise</option>
            <option value="balanced">Balanced</option>
            <option value="detailed">Detailed with reasoning</option>
          </NativeSelect>
        </FieldRow>
      </div>

      <Button type="button" onClick={handleSavePreferences}>
        <Save className="size-4" />
        Save preferences
      </Button>
    </div>
  );
}
