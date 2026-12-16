"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  Download,
  Mail,
  MessageCircle,
  Pencil,
  Printer,
  Share2,
  WalletCards,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
  FieldLabel,
  Input,
  buttonStyles,
} from "@/components/ui";
import { apiClient, type InvoiceShareChannel } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Invoice } from "@/types";
import {
  createIdempotencyKey,
  formatInvoiceApiErrorDescription,
  invalidateInvoiceQueries,
} from "./invoice-utils";

type SendChannel = "email" | "whatsapp";

export function InvoiceActions({
  invoice,
  customerName,
}: {
  invoice: Invoice;
  customerName: string;
}) {
  const { toast } = useToast();
  const router = useRouter();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const activeBusiness = useAuthStore((s) => s.activeBusiness);

  const [sendChannel, setSendChannel] = useState<SendChannel | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [voidReason, setVoidReason] = useState("");
  const [issueBusy, setIssueBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [voidBusy, setVoidBusy] = useState(false);
  const [issueIdempotencyKey, setIssueIdempotencyKey] = useState(() => createIdempotencyKey());
  const [voidIdempotencyKey, setVoidIdempotencyKey] = useState(() => createIdempotencyKey());

  const isDraft = invoice.status === "draft";
  const isCancelled = invoice.status === "cancelled";
  const isOwner = activeBusiness?.role === "owner";
  const canVoid = isOwner && !isCancelled && invoice.amountPaid === 0;
  const canPay = !isDraft && !isCancelled && invoice.balanceDue > 0;
  const anyBusy = issueBusy || pdfBusy || shareBusy || voidBusy;

  const handleIssue = async () => {
    if (!activeBusinessId || issueBusy) return;
    setIssueBusy(true);
    try {
      const issued = await apiClient.invoices.issue(activeBusinessId, invoice.id, {
        version: invoice.version,
        idempotencyKey: issueIdempotencyKey,
      });
      await invalidateInvoiceQueries(queryClient, activeBusinessId, invoice.id, invoice.orderId);
      setIssueIdempotencyKey(createIdempotencyKey());
      toast({
        title: "Invoice issued",
        description: `${issued.invoiceNumber} is now finalized and ready to share.`,
        variant: "success",
      });
      router.refresh();
    } catch (error) {
      await invalidateInvoiceQueries(queryClient, activeBusinessId, invoice.id, invoice.orderId);
      toast({
        title: "Could not issue invoice",
        description: formatInvoiceApiErrorDescription(error, "Please check stock and try again."),
        variant: "error",
      });
    } finally {
      setIssueBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeBusinessId || pdfBusy) return;
    setPdfBusy(true);
    try {
      const { blob, filename } = await apiClient.invoices.downloadPdf(
        activeBusinessId,
        invoice.id,
        `${invoice.invoiceNumber}.pdf`
      );
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
      toast({
        title: "PDF downloaded",
        description: `${filename} downloaded successfully.`,
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Could not download PDF",
        description: formatInvoiceApiErrorDescription(error, "Please try again."),
        variant: "error",
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const handleShare = async (channel: InvoiceShareChannel) => {
    if (!activeBusinessId || shareBusy) return;
    setShareBusy(true);
    try {
      const result = await apiClient.invoices.share(activeBusinessId, invoice.id, channel);
      if (channel === "link" && typeof navigator !== "undefined" && navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(result.shareUrl);
        } catch {
          // Clipboard access is optional; notification below still confirms share link generation.
        }
      }
      await invalidateInvoiceQueries(queryClient, activeBusinessId, invoice.id, invoice.orderId);
      setSendChannel(null);
      toast({
        title: channel === "link" ? "Share link ready" : "Invoice delivery queued",
        description:
          channel === "link"
            ? "Share URL generated and copied to clipboard when available."
            : `${invoice.invoiceNumber} queued for ${customerName} via ${channel}.`,
        variant: "success",
      });
      router.refresh();
    } catch (error) {
      toast({
        title: "Could not share invoice",
        description: formatInvoiceApiErrorDescription(error, "Please try again."),
        variant: "error",
      });
    } finally {
      setShareBusy(false);
    }
  };

  const handleVoid = async () => {
    if (!activeBusinessId || voidBusy) return;
    setVoidBusy(true);
    try {
      const reason = voidReason.trim();
      await apiClient.invoices.void(
        activeBusinessId,
        invoice.id,
        reason ? { reason } : undefined,
        {
          version: invoice.version,
          idempotencyKey: voidIdempotencyKey,
        }
      );
      await invalidateInvoiceQueries(queryClient, activeBusinessId, invoice.id, invoice.orderId);
      setVoidIdempotencyKey(createIdempotencyKey());
      setCancelOpen(false);
      setVoidReason("");
      toast({
        title: "Invoice voided",
        description: `${invoice.invoiceNumber} is now cancelled and standalone stock has been restored.`,
        variant: "success",
      });
      router.refresh();
    } catch (error) {
      await invalidateInvoiceQueries(queryClient, activeBusinessId, invoice.id, invoice.orderId);
      toast({
        title: "Could not void invoice",
        description: formatInvoiceApiErrorDescription(error, "Please review invoice status and try again."),
        variant: "error",
      });
    } finally {
      setVoidBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        {isDraft ? (
          <Button
            disabled={anyBusy}
            isLoading={issueBusy}
            leadingIcon={CheckCircle2}
            onClick={() => void handleIssue()}
            size="sm"
          >
            Issue invoice
          </Button>
        ) : null}
        <button
          className={buttonStyles({ variant: "outline", size: "sm" })}
          onClick={() => window.print()}
          type="button"
        >
          <Printer className="size-4" /> Print
        </button>
        <Button
          disabled={anyBusy}
          isLoading={pdfBusy}
          leadingIcon={Download}
          onClick={() => void handleDownloadPdf()}
          size="sm"
          variant="outline"
        >
          Download PDF
        </Button>
        <Button
          disabled={anyBusy}
          isLoading={shareBusy && !sendChannel}
          leadingIcon={Share2}
          onClick={() => void handleShare("link")}
          size="sm"
          variant="outline"
        >
          Share
        </Button>
        <Button
          disabled={anyBusy}
          leadingIcon={Mail}
          onClick={() => setSendChannel("email")}
          size="sm"
          variant="outline"
        >
          Email
        </Button>
        <Button
          disabled={anyBusy}
          leadingIcon={MessageCircle}
          onClick={() => setSendChannel("whatsapp")}
          size="sm"
          variant="outline"
        >
          WhatsApp
        </Button>
        {canPay ? (
          <Link
            className={buttonStyles({ size: "sm" })}
            href={`/payments/record?invoiceId=${invoice.id}&customerId=${invoice.customerId}`}
          >
            <WalletCards className="size-4" /> Record payment
          </Link>
        ) : null}
        {isDraft ? (
          <Link
            className={buttonStyles({ variant: "outline", size: "sm" })}
            href={`/invoices/${invoice.id}/edit`}
          >
            <Pencil className="size-4" /> Edit draft
          </Link>
        ) : null}
        {canVoid ? (
          <Button
            disabled={anyBusy}
            leadingIcon={Ban}
            onClick={() => setCancelOpen(true)}
            size="sm"
            variant="ghost"
          >
            Void invoice
          </Button>
        ) : null}
      </div>

      <Dialog onOpenChange={(open) => !open && !shareBusy && setSendChannel(null)} open={Boolean(sendChannel)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send invoice via {sendChannel === "whatsapp" ? "WhatsApp" : "email"}?</DialogTitle>
            <DialogDescription>
              Queue {invoice.invoiceNumber} for {customerName} and update delivery tracking.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={shareBusy} variant="outline">Go back</Button>
            </DialogClose>
            <Button
              isLoading={shareBusy}
              leadingIcon={sendChannel === "whatsapp" ? MessageCircle : Mail}
              onClick={() => sendChannel && void handleShare(sendChannel)}
            >
              Confirm send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog onOpenChange={(open) => !voidBusy && setCancelOpen(open)} open={cancelOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Void {invoice.invoiceNumber}?</DialogTitle>
            <DialogDescription>
              Voiding cancels this invoice, restores standalone stock if issued, and unlinks any attached order.
            </DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="void-reason">Cancellation reason (optional)</FieldLabel>
            <Input
              id="void-reason"
              maxLength={500}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="e.g. Duplicate draft or returned items"
              value={voidReason}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={voidBusy} variant="outline">Keep invoice</Button>
            </DialogClose>
            <Button
              isLoading={voidBusy}
              onClick={() => void handleVoid()}
              variant="destructive"
            >
              Confirm void
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
