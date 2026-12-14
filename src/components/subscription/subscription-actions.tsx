"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { createIdempotencyKey } from "@/components/orders/order-utils";
import { useToast } from "@/components/providers/toast-provider";
import {
  ApiError,
  apiClient,
  type Plan,
  type SubscriptionCheckoutResult,
  type SubscriptionSummary,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import {
  formatPlanMonthlyPrice,
  isLocalStubCheckout,
  loadRazorpayCheckoutScript,
} from "@/lib/subscription-helpers";
import { formatDate } from "@/lib/utils";
import {
  Badge,
  Button,
  buttonStyles,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Textarea,
} from "@/components/ui";
import { useInvalidateSubscription } from "./use-subscription";

export function SubscriptionActions({ summary }: { summary: SubscriptionSummary }) {
  const { toast } = useToast();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);
  const invalidateSubscription = useInvalidateSubscription();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(true);
  const [reason, setReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [cancelKey, setCancelKey] = useState(() => createIdempotencyKey());

  const liveSub = summary.subscription;
  const isPaidLive =
    Boolean(liveSub) &&
    summary.effectivePlanKey !== "free" &&
    ["active", "pending", "authenticated", "halted"].includes(liveSub!.status);
  const canCancel = isPaidLive && !liveSub!.cancelAtPeriodEnd;
  const hasRealManageUrl =
    Boolean(liveSub?.checkoutUrl) && !liveSub!.checkoutUrl!.includes("sub_local_");
  const isOwner = activeBusiness?.role === "owner" || activeBusiness?.role === "admin";

  const handleCancel = async () => {
    if (!activeBusinessId || !liveSub) return;
    setCancelling(true);
    try {
      await apiClient.subscriptions.cancel(
        activeBusinessId,
        {
          cancelAtPeriodEnd,
          reason: reason.trim() || undefined,
        },
        {
          version: liveSub.version,
          idempotencyKey: cancelKey,
        }
      );
      await invalidateSubscription();
      setCancelKey(createIdempotencyKey());
      setCancelOpen(false);
      setReason("");
      toast({
        title: cancelAtPeriodEnd ? "Cancellation scheduled" : "Subscription cancelled",
        description: cancelAtPeriodEnd
          ? `Your ${summary.plan.name} features remain active until ${formatDate(liveSub.currentPeriodEnd)}.`
          : "Your workspace has switched back to the Free plan.",
        variant: "warning",
      });
    } catch (error) {
      if (error instanceof ApiError && error.code === "version_conflict") {
        await invalidateSubscription();
        setCancelKey(createIdempotencyKey());
      }
      toast({
        title: "Could not cancel subscription",
        description:
          error instanceof ApiError
            ? error.message
            : "Please refresh and try again.",
        variant: "error",
      });
    } finally {
      setCancelling(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {summary.pendingCheckout ? (
        <Link
          href={`/subscription/checkout?plan=${summary.pendingCheckout.planKey}`}
          className={buttonStyles({ variant: "primary" })}
        >
          <CreditCard className="size-4" />
          Complete {summary.pendingCheckout.planKey} checkout
        </Link>
      ) : null}

      {hasRealManageUrl && liveSub?.checkoutUrl ? (
        <a
          href={liveSub.checkoutUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonStyles({ variant: "outline" })}
        >
          Manage on Razorpay
          <ArrowUpRight className="size-4" />
        </a>
      ) : (
        <Link href="/subscription/plans" className={buttonStyles({ variant: "outline" })}>
          Change plan
        </Link>
      )}

      {canCancel ? (
        <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
          <DialogTrigger asChild>
            <Button variant="ghost" className="text-danger" disabled={!isOwner}>
              Cancel subscription
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <span className="grid size-11 place-items-center rounded-xl bg-warning-soft text-warning">
                <AlertTriangle className="size-5" />
              </span>
              <DialogTitle>Cancel your {summary.plan.name} subscription?</DialogTitle>
              <DialogDescription>
                Choose whether to keep {summary.plan.name} benefits until{" "}
                {liveSub?.currentPeriodEnd
                  ? formatDate(liveSub.currentPeriodEnd)
                  : "the end of the current cycle"}{" "}
                or downgrade immediately.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4">
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setCancelAtPeriodEnd(true)}
                  className={`rounded-xl border p-3 text-left text-sm transition-colors ${
                    cancelAtPeriodEnd
                      ? "border-primary bg-primary-soft/40 font-semibold"
                      : "border-border hover:bg-surface-muted"
                  }`}
                >
                  <p>At period end</p>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">
                    Keep paid limits until renewal date
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setCancelAtPeriodEnd(false)}
                  className={`rounded-xl border p-3 text-left text-sm transition-colors ${
                    !cancelAtPeriodEnd
                      ? "border-danger bg-danger-soft/40 font-semibold"
                      : "border-border hover:bg-surface-muted"
                  }`}
                >
                  <p>Cancel immediately</p>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">
                    Return to Free limits right away
                  </p>
                </button>
              </div>

              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Reason (optional)</span>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Seasonal pause, switching plans, or team size change..."
                  rows={2}
                />
              </label>

              <div className="rounded-xl bg-muted p-4 text-sm">
                <p className="font-semibold">What happens when Free limits apply</p>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-muted-foreground">
                  <li>Monthly allowance returns to Free tier quotas (25 invoices, 25 AI actions)</li>
                  <li>Existing customers, products, invoices, and orders remain intact</li>
                </ul>
              </div>
            </div>

            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" disabled={cancelling}>
                  Keep {summary.plan.name}
                </Button>
              </DialogClose>
              <Button variant="destructive" onClick={handleCancel} disabled={cancelling}>
                {cancelling ? (
                  <>
                    <LoaderCircle className="size-4 animate-spin" />
                    Cancelling…
                  </>
                ) : (
                  "Confirm cancellation"
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}

export function CheckoutAction({ plan }: { plan: Plan }) {
  const router = useRouter();
  const { toast } = useToast();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);
  const user = useAuthStore((s) => s.user);
  const invalidateSubscription = useInvalidateSubscription();

  const [processing, setProcessing] = useState(false);
  const [stubResult, setStubResult] = useState<SubscriptionCheckoutResult | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());

  const canManageBilling = activeBusiness?.role === "owner";

  const startCheckout = async () => {
    if (!activeBusinessId) return;
    if (plan.planKey !== "pro" && plan.planKey !== "premium") {
      toast({
        title: "Invalid checkout plan",
        description: "Only Pro and Premium plans require Razorpay checkout.",
        variant: "error",
      });
      return;
    }

    setProcessing(true);
    try {
      const result = await apiClient.subscriptions.checkout(
        activeBusinessId,
        {
          planKey: plan.planKey,
          totalCount: 12,
        },
        { idempotencyKey }
      );
      await invalidateSubscription();

      if (isLocalStubCheckout(result.checkout.keyId)) {
        setStubResult(result);
        setProcessing(false);
        toast({
          title: "Checkout session created (local stub)",
          description: "Live Razorpay keys are not configured; awaiting webhook activation.",
          variant: "info",
        });
        return;
      }

      await loadRazorpayCheckoutScript();
      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout failed to initialize.");
      }

      const rzp = new window.Razorpay({
        key: result.checkout.keyId!,
        subscription_id: result.checkout.subscriptionId,
        name: "AI-BOS",
        description: `${result.plan.name} plan (${formatPlanMonthlyPrice(result.plan.priceMinor)}/month)`,
        prefill: {
          name: user?.fullName,
          email: user?.email,
          contact: user?.mobile ?? undefined,
        },
        notes: {
          businessId: activeBusinessId,
          planKey: result.plan.planKey,
        },
        handler: () => {
          void invalidateSubscription();
          router.push(
            `/subscription/success?plan=${encodeURIComponent(result.plan.planKey)}&sub=${encodeURIComponent(result.subscription.id)}`
          );
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
            router.push(
              `/subscription/failed?plan=${encodeURIComponent(result.plan.planKey)}&reason=dismissed`
            );
          },
        },
      });

      rzp.open();
      setProcessing(false);
    } catch (error) {
      setProcessing(false);
      if (error instanceof ApiError && error.code === "idempotency_conflict") {
        setIdempotencyKey(createIdempotencyKey());
      }
      toast({
        title: "Could not start checkout",
        description:
          error instanceof ApiError || error instanceof Error
            ? error.message
            : "Please try again in a moment.",
        variant: "error",
      });
    }
  };

  if (stubResult) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-info/30 bg-info-soft/45 p-4 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-foreground">Razorpay Local Stub Session</span>
            <Badge variant="warning">Awaiting webhook</Badge>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Your backend checkout record was persisted in PostgreSQL (`status: {stubResult.subscription.status}`). Live Razorpay checkout is unavailable because `RAZORPAY_KEY_ID` is in local stub mode (`rzp_test_local`). Entitlements remain unchanged until a signed Razorpay webhook activates this subscription.
          </p>
          <dl className="mt-3 space-y-1.5 border-t border-border/60 pt-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Provider subscription</dt>
              <dd className="font-mono font-semibold">{stubResult.checkout.subscriptionId}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">Internal ID</dt>
              <dd className="font-mono">{stubResult.subscription.id.slice(0, 12)}…</dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col gap-2">
          <Link
            href={`/subscription/success?plan=${encodeURIComponent(stubResult.plan.planKey)}&sub=${encodeURIComponent(stubResult.subscription.id)}`}
            className={buttonStyles({ block: true, size: "lg" })}
          >
            <RefreshCw className="size-4" />
            Check activation status
          </Link>
          <Link
            href="/subscription"
            className={buttonStyles({ variant: "outline", block: true })}
          >
            Back to subscription overview
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {!canManageBilling && activeBusiness ? (
        <p className="rounded-xl border border-warning/30 bg-warning-soft/50 p-3 text-xs text-foreground">
          Only the business owner can authorize paid subscription upgrades. Ask the owner if checkout is restricted.
        </p>
      ) : null}
      <Button
        block
        size="lg"
        onClick={startCheckout}
        disabled={processing || !activeBusinessId}
      >
        {processing ? (
          <>
            <LoaderCircle className="size-4.5 animate-spin" />
            Starting Razorpay checkout…
          </>
        ) : (
          <>
            <ShieldCheck className="size-4.5" />
            Continue to Razorpay checkout
          </>
        )}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-[0.7rem] text-muted-foreground">
        <CheckCircle2 className="size-3.5 text-success" />
        Plan activates only after server-verified Razorpay webhook confirmation
      </p>
    </div>
  );
}
