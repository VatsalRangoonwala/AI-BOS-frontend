"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  BellRing,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Store,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useToast } from "@/components/providers/toast-provider";
import { StatusBadge } from "@/components/shared";
import {
  Badge,
  Button,
  buttonStyles,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CheckboxField,
  EmptyState,
  ErrorState,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  NativeSelect,
  Skeleton,
  SkeletonGroup,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  type NotificationPreferencesData,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDateTime } from "@/lib/utils";
import type { DeliveryChannel, DeliveryStatus, OutboxStatus } from "@/types";

interface PreferencesFormState {
  emailEnabled: boolean;
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  paymentRemindersEnabled: boolean;
  stockAlertsEnabled: boolean;
  orderUpdatesEnabled: boolean;
  weeklySummaryEnabled: boolean;
  notificationEmail: string;
  whatsappPhone: string;
  smsPhone: string;
  whatsappOptedIn: boolean;
}

const DEFAULT_FORM_STATE: PreferencesFormState = {
  emailEnabled: true,
  smsEnabled: false,
  whatsappEnabled: false,
  paymentRemindersEnabled: true,
  stockAlertsEnabled: true,
  orderUpdatesEnabled: true,
  weeklySummaryEnabled: false,
  notificationEmail: "",
  whatsappPhone: "",
  smsPhone: "",
  whatsappOptedIn: false,
};

function toPreferencesFormState(
  prefs?: NotificationPreferencesData
): PreferencesFormState {
  if (!prefs) return DEFAULT_FORM_STATE;
  return {
    emailEnabled: prefs.emailEnabled,
    smsEnabled: prefs.smsEnabled,
    whatsappEnabled: prefs.whatsappEnabled,
    paymentRemindersEnabled: prefs.paymentRemindersEnabled,
    stockAlertsEnabled: prefs.stockAlertsEnabled,
    orderUpdatesEnabled: prefs.orderUpdatesEnabled,
    weeklySummaryEnabled: prefs.weeklySummaryEnabled,
    notificationEmail: prefs.notificationEmail ?? "",
    whatsappPhone: prefs.whatsappPhone ?? "",
    smsPhone: prefs.smsPhone ?? "",
    whatsappOptedIn: prefs.whatsappOptedIn,
  };
}

function SettingsLoadingSkeleton() {
  return (
    <SkeletonGroup label="Loading notification settings" className="space-y-6">
      <Skeleton className="h-64 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </SkeletonGroup>
  );
}

export function NotificationSettingsView() {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const { toast } = useToast();

  const canManage =
    activeBusiness?.role === "owner" || activeBusiness?.role === "admin";

  const [draftOverrides, setDraftOverrides] = useState<{
    sourceKey: string;
    values: Partial<PreferencesFormState>;
  } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const [deliveryChannelFilter, setDeliveryChannelFilter] = useState<
    "all" | DeliveryChannel
  >("all");
  const [deliveryStatusFilter, setDeliveryStatusFilter] = useState<
    "all" | DeliveryStatus
  >("all");
  const [outboxStatusFilter, setOutboxStatusFilter] = useState<
    "all" | OutboxStatus
  >("dead_letter");

  const prefsQuery = useQuery({
    queryKey: ["notification-preferences", activeBusinessId],
    queryFn: () => apiClient.notificationPreferences.get(activeBusinessId!),
    enabled: Boolean(activeBusinessId),
  });

  const currentSourceKey = prefsQuery.data
    ? `${activeBusinessId}:${prefsQuery.data.updatedAt}`
    : "";
  const activeDraft =
    draftOverrides && draftOverrides.sourceKey === currentSourceKey
      ? draftOverrides.values
      : null;
  const dirty = Boolean(activeDraft && Object.keys(activeDraft).length > 0);
  const form: PreferencesFormState = {
    ...toPreferencesFormState(prefsQuery.data),
    ...activeDraft,
  };

  const deliveriesQuery = useInfiniteQuery({
    queryKey: [
      "notification-deliveries",
      activeBusinessId,
      deliveryChannelFilter,
      deliveryStatusFilter,
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient.notificationDeliveries.list(activeBusinessId!, {
        channel:
          deliveryChannelFilter === "all" ? undefined : deliveryChannelFilter,
        status:
          deliveryStatusFilter === "all" ? undefined : deliveryStatusFilter,
        limit: 15,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(activeBusinessId) && canManage,
  });

  const outboxQuery = useInfiniteQuery({
    queryKey: ["outbox-events", activeBusinessId, outboxStatusFilter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient.outbox.list(activeBusinessId!, {
        status: outboxStatusFilter === "all" ? undefined : outboxStatusFilter,
        limit: 15,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(activeBusinessId) && canManage,
  });

  const savePrefsMutation = useMutation({
    mutationFn: (payload: PreferencesFormState) =>
      apiClient.notificationPreferences.update(activeBusinessId!, {
        emailEnabled: payload.emailEnabled,
        smsEnabled: payload.smsEnabled,
        whatsappEnabled: payload.whatsappEnabled,
        paymentRemindersEnabled: payload.paymentRemindersEnabled,
        stockAlertsEnabled: payload.stockAlertsEnabled,
        orderUpdatesEnabled: payload.orderUpdatesEnabled,
        weeklySummaryEnabled: payload.weeklySummaryEnabled,
        notificationEmail: payload.notificationEmail.trim() || null,
        whatsappPhone: payload.whatsappPhone.trim() || null,
        smsPhone: payload.smsPhone.trim() || null,
        whatsappOptedIn: payload.whatsappOptedIn,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(
        ["notification-preferences", activeBusinessId],
        updated
      );
      setDraftOverrides(null);
      setFieldErrors({});
      toast({
        title: "Notification preferences saved",
        description: "Delivery channels and alert rules have been updated.",
        variant: "success",
      });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fieldErrors) {
        setFieldErrors(error.fieldErrors);
      }
      if (
        error instanceof ApiError &&
        (error.code === "plan_limit_exceeded" || error.code === "plan_upgrade_required")
      ) {
        toast({
          title: "Plan upgrade required",
          description: error.message,
          variant: "warning",
          action: (
            <Link href="/subscription/plans" className={buttonStyles({ size: "sm" })}>
              Upgrade plan
            </Link>
          ),
        });
        return;
      }
      toast({
        title: "Could not save notification preferences",
        description:
          error instanceof ApiError ? error.message : "Please review your inputs.",
        variant: "error",
      });
    },
  });

  const replayOutboxMutation = useMutation({
    mutationFn: (eventId: string) =>
      apiClient.outbox.replay(activeBusinessId!, eventId),
    onSuccess: async () => {
      if (!activeBusinessId) return;
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["outbox-events", activeBusinessId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["notification-deliveries", activeBusinessId],
        }),
      ]);
      toast({
        title: "Event queued for retry",
        description: "The worker will re-process the outbox job shortly.",
        variant: "success",
      });
    },
    onError: (error) => {
      toast({
        title: "Could not replay outbox event",
        description:
          error instanceof ApiError ? error.message : "Please try again.",
        variant: "error",
      });
    },
  });

  const updateField = <K extends keyof PreferencesFormState>(
    key: K,
    value: PreferencesFormState[K]
  ) => {
    setDraftOverrides((current) => {
      const base =
        current && current.sourceKey === currentSourceKey ? current.values : {};
      return {
        sourceKey: currentSourceKey,
        values: { ...base, [key]: value },
      };
    });
    setFieldErrors((current) => {
      if (!(key in current)) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (!canManage || !activeBusinessId) return;

    const nextErrors: Record<string, string> = {};
    if (
      (form.whatsappEnabled || form.whatsappOptedIn) &&
      !form.whatsappPhone.trim()
    ) {
      nextErrors.whatsappPhone =
        "Enter a WhatsApp phone number before enabling WhatsApp alerts or opt-in.";
    }
    if (
      form.smsPhone.trim() &&
      (form.smsPhone.trim().length < 7 || form.smsPhone.trim().length > 30)
    ) {
      nextErrors.smsPhone = "SMS phone must be between 7 and 30 characters.";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    savePrefsMutation.mutate(form);
  };

  if (!isInitialized) {
    return <SettingsLoadingSkeleton />;
  }

  if (!activeBusinessId) {
    return (
      <EmptyState
        icon={Store}
        title="No active business workspace selected"
        description="Select a workspace to configure alert preferences and external delivery channels."
        action={{ label: "Create business", href: "/onboarding" }}
      />
    );
  }

  if (prefsQuery.isLoading) {
    return <SettingsLoadingSkeleton />;
  }

  if (prefsQuery.isError || !prefsQuery.data) {
    return (
      <ErrorState
        title="Could not load notification preferences"
        description={
          prefsQuery.error instanceof ApiError
            ? prefsQuery.error.message
            : prefsQuery.error instanceof Error
              ? prefsQuery.error.message
              : "Unable to load notification settings."
        }
        action={
          <Button onClick={() => void prefsQuery.refetch()}>Try again</Button>
        }
      />
    );
  }

  const deliveries = (deliveriesQuery.data?.pages ?? []).flatMap(
    (page) => page.deliveries
  );
  const outboxEvents = (outboxQuery.data?.pages ?? []).flatMap(
    (page) => page.events
  );

  return (
    <div className="space-y-6">
      {!canManage ? (
        <Card className="border-warning/30 bg-warning-soft/40">
          <CardContent className="flex items-start gap-3 p-4 text-sm">
            <ShieldAlert className="mt-0.5 size-5 shrink-0 text-warning" />
            <div>
              <p className="font-semibold">View-only access ({activeBusiness?.role ?? "staff"})</p>
              <p className="mt-0.5 text-muted-foreground">
                Only business owners and admins can change notification channels,
                contact addresses, or view delivery and outbox logs.
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <form onSubmit={handleSave} className="space-y-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Alert channels & event categories</CardTitle>
              <p className="mt-1 text-sm text-muted-foreground">
                Choose how alerts and automated reminders are dispatched for{" "}
                {activeBusiness?.businessName || "this workspace"}.
              </p>
            </div>
            <Badge variant={canManage ? "primary" : "neutral"}>
              {canManage ? "Owner/Admin editable" : "Read only"}
            </Badge>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Delivery channels
              </p>
              <CheckboxField
                label="Email notifications"
                description="Send invoice copies and payment reminders over email."
                checked={form.emailEnabled}
                disabled={!canManage}
                onChange={(e) => updateField("emailEnabled", e.target.checked)}
              />
              <CheckboxField
                label="WhatsApp notifications"
                description="Enable automated WhatsApp invoice sharing and payment follow-ups (requires explicit opt-in below)."
                checked={form.whatsappEnabled}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("whatsappEnabled", e.target.checked)
                }
              />
              <CheckboxField
                label="SMS notifications"
                description="Enable automated SMS payment reminders through the configured backend SMS gateway."
                checked={form.smsEnabled}
                disabled={!canManage}
                onChange={(e) => updateField("smsEnabled", e.target.checked)}
              />
            </div>

            <div className="space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Business alert rules
              </p>
              <CheckboxField
                label="Payment reminders"
                description="Dispatch scheduled and overdue invoice payment reminders."
                checked={form.paymentRemindersEnabled}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("paymentRemindersEnabled", e.target.checked)
                }
              />
              <CheckboxField
                label="Low stock alerts"
                description="Create inbox alerts whenever products fall to or below reorder thresholds."
                checked={form.stockAlertsEnabled}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("stockAlertsEnabled", e.target.checked)
                }
              />
              <CheckboxField
                label="Order updates"
                description="Notify workspace members when new orders are placed or completed."
                checked={form.orderUpdatesEnabled}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("orderUpdatesEnabled", e.target.checked)
                }
              />
              <CheckboxField
                label="Weekly summary digest"
                description="Receive an executive digest summarizing weekly sales and dues."
                checked={form.weeklySummaryEnabled}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("weeklySummaryEnabled", e.target.checked)
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Contact endpoints & WhatsApp opt-in consent</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Verify destination contacts and explicit WhatsApp consent before
              automated messaging runs.
            </p>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-4 md:grid-cols-3">
              <Field>
                <FieldLabel htmlFor="notification-email">
                  Notification email
                </FieldLabel>
                <Input
                  id="notification-email"
                  type="email"
                  placeholder="billing@business.in"
                  value={form.notificationEmail}
                  disabled={!canManage}
                  invalid={Boolean(fieldErrors.notificationEmail)}
                  onChange={(e) =>
                    updateField("notificationEmail", e.target.value)
                  }
                />
                {fieldErrors.notificationEmail ? (
                  <FieldError>{fieldErrors.notificationEmail}</FieldError>
                ) : (
                  <FieldDescription>
                    Optional reply/summary email override.
                  </FieldDescription>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="whatsapp-phone">WhatsApp phone</FieldLabel>
                <Input
                  id="whatsapp-phone"
                  type="tel"
                  placeholder="+919876543210"
                  value={form.whatsappPhone}
                  disabled={!canManage}
                  invalid={Boolean(fieldErrors.whatsappPhone)}
                  onChange={(e) => updateField("whatsappPhone", e.target.value)}
                />
                {fieldErrors.whatsappPhone ? (
                  <FieldError>{fieldErrors.whatsappPhone}</FieldError>
                ) : (
                  <FieldDescription>
                    E.164 format (+91...) recommended.
                  </FieldDescription>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="sms-phone">SMS phone</FieldLabel>
                <Input
                  id="sms-phone"
                  type="tel"
                  placeholder="+919876543210"
                  value={form.smsPhone}
                  disabled={!canManage}
                  invalid={Boolean(fieldErrors.smsPhone)}
                  onChange={(e) => updateField("smsPhone", e.target.value)}
                />
                {fieldErrors.smsPhone ? (
                  <FieldError>{fieldErrors.smsPhone}</FieldError>
                ) : (
                  <FieldDescription>
                    Optional fallback mobile number for SMS alerts (customer reminders use each customer&apos;s phone).
                  </FieldDescription>
                )}
              </Field>
            </div>

            <div className="rounded-xl border border-border bg-muted/35 p-4">
              <CheckboxField
                label="WhatsApp opt-in consent confirmed"
                description="Automated WhatsApp invoice shares and payment reminders will remain suppressed unless both WhatsApp notifications and explicit opt-in consent are enabled."
                checked={form.whatsappOptedIn}
                disabled={!canManage}
                onChange={(e) =>
                  updateField("whatsappOptedIn", e.target.checked)
                }
              />
              <p className="mt-2 flex items-center gap-1.5 pl-8 text-xs text-muted-foreground">
                <CheckCircle2 className="size-3.5 text-success" />
                {prefsQuery.data.whatsappOptedInAt
                  ? `Consent recorded on ${formatDateTime(prefsQuery.data.whatsappOptedInAt)}`
                  : "No WhatsApp opt-in consent recorded yet."}
              </p>
            </div>

            {canManage ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs text-muted-foreground">
                  Last updated {formatDateTime(prefsQuery.data.updatedAt)}
                </p>
                <Button
                  type="submit"
                  disabled={!dirty || savePrefsMutation.isPending}
                >
                  {savePrefsMutation.isPending ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save preferences"
                  )}
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </form>

      {canManage ? (
        <div className="grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <BellRing className="size-4 text-primary" />
                    External delivery logs
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Privacy-masked email, WhatsApp, and SMS dispatch audit trail.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <NativeSelect
                  aria-label="Filter delivery channel"
                  value={deliveryChannelFilter}
                  onChange={(e) =>
                    setDeliveryChannelFilter(
                      e.target.value as "all" | DeliveryChannel
                    )
                  }
                >
                  <option value="all">All channels</option>
                  <option value="email">Email</option>
                  <option value="whatsapp">WhatsApp</option>
                  <option value="sms">SMS</option>
                </NativeSelect>
                <NativeSelect
                  aria-label="Filter delivery status"
                  value={deliveryStatusFilter}
                  onChange={(e) =>
                    setDeliveryStatusFilter(
                      e.target.value as "all" | DeliveryStatus
                    )
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="sent">Sent</option>
                  <option value="delivered">Delivered</option>
                  <option value="suppressed">Suppressed</option>
                  <option value="failed">Failed</option>
                  <option value="pending">Pending</option>
                </NativeSelect>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {deliveriesQuery.isLoading ? (
                <Skeleton className="h-36 w-full rounded-xl" />
              ) : deliveriesQuery.isError ? (
                <ErrorState
                  compact
                  title="Could not load delivery logs"
                  description={
                    deliveriesQuery.error instanceof ApiError
                      ? deliveriesQuery.error.message
                      : "Unable to load delivery audit logs."
                  }
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void deliveriesQuery.refetch()}
                    >
                      Retry
                    </Button>
                  }
                />
              ) : deliveries.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No external notification deliveries recorded yet.
                </p>
              ) : (
                <>
                  {deliveries.map((delivery) => (
                    <div
                      key={delivery.id}
                      className="rounded-xl border border-border p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="neutral">{delivery.channel}</Badge>
                          <span className="font-semibold">
                            {delivery.template}
                          </span>
                        </div>
                        <StatusBadge status={delivery.status} />
                      </div>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        To {delivery.destinationMasked} · Provider{" "}
                        {delivery.provider} · Consent {delivery.consentSource}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Attempts: {delivery.attempts} ·{" "}
                        {formatDateTime(delivery.sentAt ?? delivery.createdAt)}
                      </p>
                      {delivery.lastError ? (
                        <p className="mt-1.5 rounded-lg bg-danger-soft px-2.5 py-1.5 text-xs text-destructive">
                          {delivery.lastError}
                        </p>
                      ) : null}
                    </div>
                  ))}
                  {deliveriesQuery.hasNextPage ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={deliveriesQuery.isFetchingNextPage}
                      onClick={() => void deliveriesQuery.fetchNextPage()}
                    >
                      {deliveriesQuery.isFetchingNextPage
                        ? "Loading..."
                        : "Load more deliveries"}
                    </Button>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <RefreshCw className="size-4 text-primary" />
                    Outbox queue & dead-letter replay
                  </CardTitle>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Inspect asynchronous delivery jobs and safely replay failed
                    dead-letter events.
                  </p>
                </div>
              </div>
              <NativeSelect
                aria-label="Filter outbox status"
                value={outboxStatusFilter}
                onChange={(e) =>
                  setOutboxStatusFilter(
                    e.target.value as "all" | OutboxStatus
                  )
                }
              >
                <option value="dead_letter">Dead-letter only</option>
                <option value="all">All outbox events</option>
                <option value="pending">Pending</option>
                <option value="processing">Processing</option>
                <option value="processed">Processed</option>
              </NativeSelect>
            </CardHeader>
            <CardContent className="space-y-3">
              {outboxQuery.isLoading ? (
                <Skeleton className="h-36 w-full rounded-xl" />
              ) : outboxQuery.isError ? (
                <ErrorState
                  compact
                  title="Could not load outbox events"
                  description={
                    outboxQuery.error instanceof ApiError
                      ? outboxQuery.error.message
                      : "Unable to load background outbox events."
                  }
                  action={
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void outboxQuery.refetch()}
                    >
                      Retry
                    </Button>
                  }
                />
              ) : outboxEvents.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {outboxStatusFilter === "dead_letter"
                    ? "No failed dead-letter outbox events need replay."
                    : "No outbox events match the selected filter."}
                </p>
              ) : (
                <>
                  {outboxEvents.map((evt) => {
                    const isReplaying =
                      replayOutboxMutation.isPending &&
                      replayOutboxMutation.variables === evt.id;
                    return (
                      <div
                        key={evt.id}
                        className="rounded-xl border border-border p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold">{evt.eventType}</span>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={evt.status} />
                            {evt.status === "dead_letter" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={isReplaying}
                                onClick={() =>
                                  replayOutboxMutation.mutate(evt.id)
                                }
                              >
                                {isReplaying ? (
                                  <Loader2 className="size-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="size-3.5" />
                                )}
                                Retry delivery
                              </Button>
                            ) : null}
                          </div>
                        </div>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {evt.aggregateType} · Attempts: {evt.attempts} ·{" "}
                          {formatDateTime(evt.createdAt)}
                        </p>
                        {evt.lastError ? (
                          <p className="mt-1.5 rounded-lg bg-danger-soft px-2.5 py-1.5 text-xs text-destructive">
                            {evt.lastError}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                  {outboxQuery.hasNextPage ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      disabled={outboxQuery.isFetchingNextPage}
                      onClick={() => void outboxQuery.fetchNextPage()}
                    >
                      {outboxQuery.isFetchingNextPage
                        ? "Loading..."
                        : "Load more events"}
                    </Button>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
