"use client";

import { AlertCircle, LifeBuoy, Loader2, MessageSquare } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { SUPPORT_TICKET_CREATED_EVENT } from "@/components/help/support-ticket-form";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from "@/components/ui";
import { apiClient, type SupportTicket } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";

const statusVariant: Record<
  SupportTicket["status"],
  { label: string; variant: "warning" | "info" | "success" | "neutral" }
> = {
  open: { label: "Open", variant: "warning" },
  in_progress: { label: "In progress", variant: "info" },
  waiting_on_user: { label: "Waiting for you", variant: "warning" },
  resolved: { label: "Resolved", variant: "success" },
  closed: { label: "Closed", variant: "neutral" },
};

const categoryLabels: Record<SupportTicket["category"], string> = {
  billing: "Billing",
  account: "Account",
  invoices: "Invoices",
  inventory: "Inventory",
  payments: "Payments",
  ai: "AI Assistant",
  technical: "Technical",
};

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(parsed);
}

export function SupportTickets() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async (businessId: string | null) => {
    if (!businessId) {
      setTickets([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const response = await apiClient.supportTickets.list(businessId);
      setTickets(response.tickets);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load support tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadTickets(activeBusinessId));
  }, [activeBusinessId, loadTickets]);

  useEffect(() => {
    const handleCreated = () => {
      void loadTickets(activeBusinessId);
    };
    window.addEventListener(SUPPORT_TICKET_CREATED_EVENT, handleCreated);
    return () => window.removeEventListener(SUPPORT_TICKET_CREATED_EVENT, handleCreated);
  }, [activeBusinessId, loadTickets]);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          <LifeBuoy className="size-4 text-primary" />
          <CardTitle>Your support tickets</CardTitle>
        </div>
        <p className="text-sm text-muted-foreground">
          {loading
            ? "Loading workspace support history…"
            : `${tickets.length} ticket${tickets.length === 1 ? "" : "s"} in this workspace.`}
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border p-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin text-primary" />
            <span>Loading tickets…</span>
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-soft/40 p-4 text-sm">
            <div className="flex items-center gap-2 text-danger">
              <AlertCircle className="size-4 shrink-0" />
              <span>{error}</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadTickets(activeBusinessId)}
            >
              Retry
            </Button>
          </div>
        ) : tickets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No support tickets submitted in this workspace yet.
          </div>
        ) : (
          tickets.map((ticket) => {
            const badge = statusVariant[ticket.status];
            return (
              <div key={ticket.id} className="rounded-xl border border-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary">
                        {ticket.ticketNumber}
                      </span>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                      <Badge variant="neutral">{categoryLabels[ticket.category]}</Badge>
                    </div>
                    <h3 className="mt-2 font-semibold">{ticket.subject}</h3>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    Submitted {formatDate(ticket.createdAt)}
                  </span>
                </div>
                {ticket.latestResponse ? (
                  <div className="mt-3 flex gap-2 rounded-xl bg-muted/55 p-3 text-xs leading-5 text-muted-foreground">
                    <MessageSquare className="mt-0.5 size-4 shrink-0 text-primary" />
                    <p>{ticket.latestResponse}</p>
                  </div>
                ) : (
                  <p className="mt-3 line-clamp-2 text-xs leading-5 text-muted-foreground">
                    {ticket.description}
                  </p>
                )}
                <p className="mt-2 text-[0.7rem] text-muted-foreground">
                  Reply email: {ticket.replyEmail}
                  {ticket.reference ? ` · Ref: ${ticket.reference}` : ""}
                </p>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
