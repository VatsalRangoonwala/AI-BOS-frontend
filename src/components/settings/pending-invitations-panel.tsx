"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, MailCheck } from "lucide-react";
import { useRef, useState } from "react";

import { useToast } from "@/components/providers/toast-provider";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  type MemberDetail,
  type PendingInvitation,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate } from "@/lib/utils";

function nextIdempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `inv-accept-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface PendingInvitationsPanelProps {
  title?: string;
  description?: string;
  hideWhenEmpty?: boolean;
  onAccepted?: (member: MemberDetail) => void;
}

export function PendingInvitationsPanel({
  title = "Pending workspace invitations",
  description = "Accept an invitation to join a team workspace immediately.",
  hideWhenEmpty = true,
  onAccepted,
}: PendingInvitationsPanelProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const switchBusiness = useAuthStore((s) => s.switchBusiness);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const idempotencyKeysRef = useRef<Record<string, string>>({});

  const invitationsQuery = useQuery({
    queryKey: ["my-invitations", user?.id],
    queryFn: () => apiClient.auth.listInvitations(),
    enabled: Boolean(isAuthenticated && user?.id),
    staleTime: 30_000,
  });

  const acceptMutation = useMutation({
    mutationFn: async (invitation: PendingInvitation) => {
      if (!idempotencyKeysRef.current[invitation.id]) {
        idempotencyKeysRef.current[invitation.id] = nextIdempotencyKey();
      }
      return apiClient.auth.acceptInvitation(invitation.id, {
        idempotencyKey: idempotencyKeysRef.current[invitation.id],
      });
    },
    onMutate: (invitation) => {
      setAcceptingId(invitation.id);
    },
    onSuccess: async (member, invitation) => {
      delete idempotencyKeysRef.current[invitation.id];
      await refreshProfile();
      switchBusiness(member.businessId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-invitations"] }),
        queryClient.invalidateQueries({ queryKey: ["team-members"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", member.businessId] }),
        queryClient.invalidateQueries({ queryKey: ["notifications", member.businessId] }),
        queryClient.invalidateQueries({ queryKey: ["subscription", member.businessId] }),
      ]);
      toast({
        title: `Joined ${invitation.businessName}`,
        description: `You now have ${invitation.role} access to this workspace.`,
        variant: "success",
      });
      onAccepted?.(member);
    },
    onError: (error, invitation) => {
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 409)
      ) {
        delete idempotencyKeysRef.current[invitation.id];
        void queryClient.invalidateQueries({ queryKey: ["my-invitations"] });
      }
      toast({
        title: "Could not accept invitation",
        description:
          error instanceof ApiError
            ? error.message
            : "Please try accepting this invitation again.",
        variant: "error",
      });
    },
    onSettled: () => {
      setAcceptingId(null);
    },
  });

  const invitations = invitationsQuery.data?.invitations ?? [];
  if (invitationsQuery.isLoading || (hideWhenEmpty && invitations.length === 0)) {
    return null;
  }

  return (
    <Card className="border-primary/25 bg-primary-soft/20">
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
            <MailCheck className="size-5" aria-hidden="true" />
          </span>
          <div>
            <CardTitle>{title}</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
        </div>
        {invitations.length > 0 ? (
          <Badge variant="primary">{invitations.length} pending</Badge>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        {invitationsQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-sm">
            <span className="text-muted-foreground">
              Unable to check pending invitations right now.
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void invitationsQuery.refetch()}
            >
              Retry
            </Button>
          </div>
        ) : invitations.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No pending business invitations for your account.
          </p>
        ) : (
          invitations.map((inv) => {
            const isBusy = acceptMutation.isPending && acceptingId === inv.id;
            const dateStr = inv.invitedAt ?? inv.createdAt;
            return (
              <div
                key={inv.id}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary-soft text-secondary">
                    <Building2 className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {inv.businessName}
                    </p>
                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      Role: <span className="font-medium text-foreground">{inv.role}</span>
                      {dateStr ? ` · invited ${formatDate(dateStr)}` : ""}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  leadingIcon={CheckCircle2}
                  disabled={acceptMutation.isPending}
                  isLoading={isBusy}
                  loadingText="Accepting…"
                  onClick={() => acceptMutation.mutate(inv)}
                >
                  Accept invitation
                </Button>
              </div>
            );
          })
        )}
      </CardContent>
    </Card>
  );
}
