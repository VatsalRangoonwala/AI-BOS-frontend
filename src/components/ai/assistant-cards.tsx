"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  FileText,
  Package,
  Pencil,
  ShoppingCart,
  Users,
  XCircle,
} from "lucide-react";

import { Badge, type BadgeVariant, Button } from "@/components/ui";
import type {
  AssistantConfirmation,
  AssistantConfirmationStatus,
  BackendAIResultCard,
} from "@/lib/api-client";
import { formatDateTime } from "@/lib/utils";
import { formatToolDisplayName, resolveSafeEntityHref } from "./assistant-utils";

const CARD_TYPE_ICONS: Record<BackendAIResultCard["type"], typeof FileText> = {
  invoice: FileText,
  analytics: BarChart3,
  inventory: Package,
  customer: Users,
  payment: CreditCard,
  order: ShoppingCart,
};

const CONFIRMATION_BADGE: Record<
  AssistantConfirmationStatus,
  { label: string; variant: BadgeVariant }
> = {
  not_required: { label: "Completed", variant: "neutral" },
  pending: { label: "Awaiting confirmation", variant: "warning" },
  confirmed: { label: "Confirmed & executed", variant: "success" },
  cancelled: { label: "Cancelled", variant: "neutral" },
  expired: { label: "Preview expired", variant: "danger" },
  failed: { label: "Execution failed", variant: "danger" },
};

interface AssistantResultCardProps {
  card: BackendAIResultCard;
  confirmation?: AssistantConfirmation;
  isBusy?: boolean;
  onConfirm?: (actionId: string) => void;
  onCancel?: (actionId: string) => void;
  onEdit?: (confirmation: AssistantConfirmation) => void;
}

function useIsExpired(expiresAt?: string, isPending = false): boolean {
  const [expiredFor, setExpiredFor] = useState<string | null>(null);

  useEffect(() => {
    if (!isPending || !expiresAt) return;
    const targetMs = Date.parse(expiresAt);
    if (!Number.isFinite(targetMs)) return;

    const remainingMs = targetMs - Date.now();
    const delay = Math.min(Math.max(remainingMs, 0), 2_147_483_647);
    const timer = window.setTimeout(() => setExpiredFor(expiresAt), delay);
    return () => window.clearTimeout(timer);
  }, [expiresAt, isPending]);

  return isPending && Boolean(expiresAt) && expiredFor === expiresAt;
}

export function AssistantResultCardView({
  card,
  confirmation,
  isBusy = false,
  onConfirm,
  onCancel,
  onEdit,
}: AssistantResultCardProps) {
  const CardIcon = CARD_TYPE_ICONS[card.type] ?? FileText;
  const activeCard =
    confirmation?.status === "confirmed" && confirmation.resultCard
      ? confirmation.resultCard
      : card;

  const badge = confirmation ? CONFIRMATION_BADGE[confirmation.status] : null;
  const entityLink =
    confirmation?.status === "confirmed"
      ? resolveSafeEntityHref(
          confirmation.resultEntityType ?? confirmation.entityType ?? activeCard.type,
          confirmation.resultEntityId ?? activeCard.relatedEntityId
        )
      : null;

  const isExpiredByClock = useIsExpired(
    confirmation?.expiresAt,
    confirmation?.status === "pending"
  );

  return (
    <div className="mt-3 rounded-lg border border-border-strong bg-background/80 p-3.5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary">
            <CardIcon className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{activeCard.title}</p>
            {confirmation ? (
              <p className="text-xs text-muted-foreground">
                {formatToolDisplayName(confirmation.toolName)}
              </p>
            ) : null}
          </div>
        </div>

        {badge ? (
          <Badge variant={isExpiredByClock ? "danger" : badge.variant} dot>
            {isExpiredByClock ? "Preview expired" : badge.label}
          </Badge>
        ) : null}
      </div>

      {activeCard.summary ? (
        <p className="mt-2.5 text-sm leading-5 text-foreground/90">{activeCard.summary}</p>
      ) : null}

      {activeCard.fields.length > 0 ? (
        <dl className="mt-3 grid grid-cols-1 gap-2 rounded-md border border-border bg-card p-2.5 sm:grid-cols-2">
          {activeCard.fields.map((field) => (
            <div key={`${field.label}-${String(field.value)}`} className="min-w-0">
              <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                {field.label}
              </dt>
              <dd className="truncate text-xs font-semibold text-foreground">
                {String(field.value)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      {confirmation?.failureReason ? (
        <div className="mt-2.5 flex items-start gap-2 rounded-md border border-destructive/20 bg-danger-soft px-3 py-2 text-xs text-danger">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <span>{confirmation.failureReason}</span>
        </div>
      ) : null}

      {confirmation?.status === "pending" && !isExpiredByClock ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          <span className="text-xs text-muted-foreground">
            Expires {formatDateTime(confirmation.expiresAt)}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {onEdit ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => onEdit(confirmation)}
              >
                <Pencil className="size-3.5" aria-hidden="true" />
                Edit request
              </Button>
            ) : null}
            {onCancel ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() => onCancel(confirmation.id)}
              >
                <XCircle className="size-3.5" aria-hidden="true" />
                Cancel
              </Button>
            ) : null}
            {onConfirm ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                isLoading={isBusy}
                disabled={isBusy}
                onClick={() => onConfirm(confirmation.id)}
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                Confirm & Execute
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {entityLink ? (
        <div className="mt-3 flex items-center justify-end border-t border-border pt-2.5">
          <Link
            href={entityLink.href}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            {entityLink.label}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
