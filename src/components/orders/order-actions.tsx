"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  Pencil,
  Play,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";

import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldDescription,
  FieldLabel,
  Textarea,
  buttonStyles,
} from "@/components/ui";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Order } from "@/types";
import { createIdempotencyKey, formatApiErrorDescription } from "./order-utils";

type ActionKind = "confirm" | "process" | "complete" | "cancel" | "toggle_draft_pending";

export function OrderActions({ order }: { order: Order }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const idempotencyRef = useRef<{ action: string; version: number | undefined; key: string } | null>(
    null
  );

  const getIdempotencyKey = (action: string) => {
    if (
      idempotencyRef.current &&
      idempotencyRef.current.action === action &&
      idempotencyRef.current.version === order.version
    ) {
      return idempotencyRef.current.key;
    }
    const key = createIdempotencyKey();
    idempotencyRef.current = { action, version: order.version, key };
    return key;
  };

  const mutation = useMutation({
    mutationFn: async ({ kind, reason }: { kind: ActionKind; reason?: string }) => {
      if (!activeBusinessId) {
        throw new Error("No active business selected");
      }
      const options = {
        idempotencyKey: getIdempotencyKey(kind),
        version: order.version,
      };
      switch (kind) {
        case "confirm":
          return apiClient.orders.confirm(activeBusinessId, order.id, options);
        case "process":
          return apiClient.orders.process(activeBusinessId, order.id, options);
        case "complete":
          return apiClient.orders.complete(activeBusinessId, order.id, options);
        case "cancel":
          return apiClient.orders.cancel(
            activeBusinessId,
            order.id,
            reason?.trim() ? { reason: reason.trim() } : undefined,
            options
          );
        case "toggle_draft_pending":
          return apiClient.orders.update(
            activeBusinessId,
            order.id,
            { status: order.status === "draft" ? "pending" : "draft" },
            { version: order.version }
          );
      }
    },
    onSuccess: (updated, variables) => {
      idempotencyRef.current = null;
      if (activeBusinessId) {
        void queryClient.invalidateQueries({ queryKey: ["order", activeBusinessId, order.id] });
        void queryClient.invalidateQueries({ queryKey: ["orders", activeBusinessId] });
        void queryClient.invalidateQueries({ queryKey: ["products", activeBusinessId] });
        void queryClient.invalidateQueries({ queryKey: ["inventory", activeBusinessId] });
      }
      if (variables.kind === "cancel") {
        setCancelOpen(false);
        setCancelReason("");
      }
      if (variables.kind === "complete") {
        setCompleteOpen(false);
      }

      const labels: Record<ActionKind, string> = {
        confirm: "Order confirmed and stock reserved",
        process: "Order marked as processing",
        complete: "Order completed and stock deducted",
        cancel: "Order cancelled",
        toggle_draft_pending: `Order moved to ${updated.status}`,
      };
      toast({
        title: labels[variables.kind],
        description: `${order.orderNumber} is now ${updated.status.replaceAll("_", " ")}.`,
        variant: "success",
      });
    },
    onError: (error) => {
      if (
        activeBusinessId &&
        error instanceof ApiError &&
        (error.code === "version_conflict" || error.code === "invalid_order_state")
      ) {
        void queryClient.invalidateQueries({ queryKey: ["order", activeBusinessId, order.id] });
        void queryClient.invalidateQueries({ queryKey: ["orders", activeBusinessId] });
      }
      toast({
        title: "Could not update order",
        description: formatApiErrorDescription(error, "Please check the order state and try again."),
        variant: "error",
      });
    },
  });

  const isBusy = mutation.isPending;
  const activeKind = mutation.variables?.kind;
  const { status } = order;
  const isEditable = status === "draft" || status === "pending";
  const canConfirm = isEditable;
  const canProcess = status === "confirmed";
  const canComplete = status === "confirmed" || status === "processing";
  const canCancel = status !== "cancelled" && status !== "completed";
  const canInvoice = status !== "cancelled";

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {canConfirm ? (
          <Button
            disabled={isBusy}
            isLoading={isBusy && activeKind === "confirm"}
            leadingIcon={ClipboardCheck}
            onClick={() => mutation.mutate({ kind: "confirm" })}
            size="sm"
          >
            Confirm order
          </Button>
        ) : null}

        {canProcess ? (
          <Button
            disabled={isBusy}
            isLoading={isBusy && activeKind === "process"}
            leadingIcon={Play}
            onClick={() => mutation.mutate({ kind: "process" })}
            size="sm"
          >
            Start processing
          </Button>
        ) : null}

        {canComplete ? (
          <Button
            disabled={isBusy}
            isLoading={isBusy && activeKind === "complete"}
            leadingIcon={CheckCircle2}
            onClick={() => setCompleteOpen(true)}
            size="sm"
            variant={canProcess ? "outline" : "primary"}
          >
            Complete order
          </Button>
        ) : null}

        {isEditable ? (
          <>
            <Link
              className={buttonStyles({ variant: "outline", size: "sm" })}
              href={`/orders/${order.id}/edit`}
            >
              <Pencil className="size-4" /> Edit order
            </Link>
            <Button
              disabled={isBusy}
              isLoading={isBusy && activeKind === "toggle_draft_pending"}
              leadingIcon={RefreshCw}
              onClick={() => mutation.mutate({ kind: "toggle_draft_pending" })}
              size="sm"
              variant="outline"
            >
              {status === "draft" ? "Mark pending" : "Move to draft"}
            </Button>
          </>
        ) : null}

        {canInvoice ? (
          <Link
            className={buttonStyles({ variant: "outline", size: "sm" })}
            href={`/invoices/new?orderId=${order.id}`}
          >
            <FilePlus2 className="size-4" /> Create invoice
          </Link>
        ) : null}

        {canCancel ? (
          <Button
            disabled={isBusy}
            leadingIcon={Ban}
            onClick={() => setCancelOpen(true)}
            size="sm"
            variant="ghost"
          >
            Cancel order
          </Button>
        ) : null}
      </div>

      <Dialog onOpenChange={setCompleteOpen} open={completeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Complete {order.orderNumber}?</DialogTitle>
            <DialogDescription>
              Completing this order permanently deducts reserved inventory from stock on hand and
              records sale movements.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={isBusy} variant="outline">
                Keep open
              </Button>
            </DialogClose>
            <Button
              disabled={isBusy}
              isLoading={isBusy && activeKind === "complete"}
              onClick={() => mutation.mutate({ kind: "complete" })}
            >
              Confirm completion
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={setCancelOpen} open={cancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel {order.orderNumber}?</DialogTitle>
            <DialogDescription>
              {status === "confirmed" || status === "processing"
                ? "Reserved stock will be released back to available inventory and the order can no longer be processed."
                : "This order will be marked cancelled and can no longer be edited or confirmed."}
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="cancel-order-reason" optional>
              Cancellation reason
            </FieldLabel>
            <Textarea
              id="cancel-order-reason"
              maxLength={500}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Optional note for the audit trail"
              rows={3}
              value={cancelReason}
            />
            <FieldDescription>Recorded in the order audit log.</FieldDescription>
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={isBusy} variant="outline">
                Keep order
              </Button>
            </DialogClose>
            <Button
              disabled={isBusy}
              isLoading={isBusy && activeKind === "cancel"}
              onClick={() => mutation.mutate({ kind: "cancel", reason: cancelReason })}
              variant="destructive"
            >
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
