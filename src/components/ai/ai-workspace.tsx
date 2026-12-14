"use client";

import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Archive,
  ArrowUp,
  Bot,
  Copy,
  Database,
  History,
  LoaderCircle,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  WifiOff,
  Wrench,
} from "lucide-react";

import { useToast } from "@/components/providers/toast-provider";
import { PageHeader } from "@/components/shared/page-header";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  Progress,
  Skeleton,
} from "@/components/ui";
import { cn } from "@/components/ui/utils";
import {
  ApiError,
  apiClient,
  type AssistantActionExecutionResult,
  type AssistantConfirmation,
  type AssistantSSEEvent,
  type BackendAIConversation,
  type BackendAIMessage,
  type BackendAIResultCard,
  type UserBusinessMembership,
} from "@/lib/api-client";
import { createIdempotencyKey } from "@/components/orders/order-utils";
import { useAIAssistantStore } from "@/lib/stores/ai-assistant-store";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate, formatDateTime, getInitials } from "@/lib/utils";
import { AssistantResultCardView } from "./assistant-cards";
import { AssistantMarkdown } from "./assistant-markdown";
import {
  formatAssistantErrorMessage,
  formatAssistantMinorAmount,
  formatToolDisplayName,
  invalidateDomainQueriesAfterAction,
  SUGGESTED_PROMPTS,
} from "./assistant-utils";

interface PendingConfirmationStreamData {
  actionId: string;
  toolName: string;
  summary: string;
  resultCard: BackendAIResultCard;
  expiresAt: string;
}

interface StreamingTurnState {
  conversationId: string;
  tempUserId: string;
  userMessageId?: string;
  assistantMessageId?: string;
  prompt: string;
  status: "thinking" | "tool_running" | "confirmation_required" | "failed";
  statusLabel: string;
  activeToolName?: string;
  streamedText: string;
  previewCard?: BackendAIResultCard;
  pendingConfirmation?: PendingConfirmationStreamData;
  errorCode?: string;
  errorMessage?: string;
  retryable: boolean;
}

function subscribeOnlineStatus(callback: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOnlineSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

function deriveConversationTitle(prompt: string): string {
  const normalized = prompt.trim().replace(/\s+/g, " ");
  if (normalized.length <= 64) return normalized;
  return `${normalized.slice(0, 61)}...`;
}

function mergeTurnIntoConversation(
  existing: BackendAIConversation | undefined,
  conversationId: string,
  businessId: string,
  userId: string,
  userMsg: BackendAIMessage,
  assistantMsg: BackendAIMessage,
  pendingConf?: PendingConfirmationStreamData
): BackendAIConversation {
  const now = assistantMsg.timestamp || new Date().toISOString();
  const base: BackendAIConversation = existing ?? {
    id: conversationId,
    businessId,
    userId,
    title: deriveConversationTitle(userMsg.content),
    model: assistantMsg.model ?? "",
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    messages: [],
    confirmations: [],
  };

  const nextMessages = [...base.messages];
  if (!nextMessages.some((m) => m.id === userMsg.id)) {
    nextMessages.push(userMsg);
  }
  const existingIdx = nextMessages.findIndex((m) => m.id === assistantMsg.id);
  if (existingIdx >= 0) {
    nextMessages[existingIdx] = assistantMsg;
  } else {
    nextMessages.push(assistantMsg);
  }

  const nextConfirmations = [...base.confirmations];
  if (
    pendingConf &&
    !nextConfirmations.some((c) => c.id === pendingConf.actionId)
  ) {
    nextConfirmations.push({
      id: pendingConf.actionId,
      conversationId,
      messageId: assistantMsg.id,
      toolName: pendingConf.toolName,
      entityType: null,
      entityId: null,
      expectedVersion: null,
      summary: pendingConf.summary,
      previewCard: pendingConf.resultCard,
      status: "pending",
      expiresAt: pendingConf.expiresAt,
      confirmedAt: null,
      cancelledAt: null,
      resultEntityType: null,
      resultEntityId: null,
      resultCard: null,
      failureReason: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    ...base,
    lastMessageAt: now,
    updatedAt: now,
    messages: nextMessages,
    confirmations: nextConfirmations,
  };
}

export function AIWorkspace() {
  const activeBusinessId = useAuthStore((state) => state.activeBusinessId);
  const activeBusiness = useAuthStore((state) => state.activeBusiness);
  const isInitialized = useAuthStore((state) => state.isInitialized);
  const userFullName = useAuthStore((state) => state.user?.fullName ?? "Owner");
  const userId = useAuthStore((state) => state.user?.id ?? "");
  const syncBusinessId = useAIAssistantStore((state) => state.syncBusinessId);

  useEffect(() => {
    syncBusinessId(activeBusinessId);
  }, [activeBusinessId, syncBusinessId]);

  if (!isInitialized) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="AI Copilot"
          title="AI Business Assistant"
          description="Ask questions about sales, dues, inventory, or prepare confirmed actions."
        />
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)_280px]">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (!activeBusinessId) {
    return (
      <div className="space-y-4">
        <PageHeader
          eyebrow="AI Copilot"
          title="AI Business Assistant"
          description="Select or create a business workspace to start a conversation."
        />
        <EmptyState
          icon={Sparkles}
          title="No active business selected"
          description="Switch to a business workspace from the top navigation or create a new business first."
          action={{ label: "Go to dashboard", href: "/dashboard" }}
        />
      </div>
    );
  }

  return (
    <AIWorkspaceActive
      key={activeBusinessId}
      businessId={activeBusinessId}
      membership={activeBusiness}
      userFullName={userFullName}
      userId={userId}
    />
  );
}

interface AIWorkspaceActiveProps {
  businessId: string;
  membership: UserBusinessMembership | null;
  userFullName: string;
  userId: string;
}

function AIWorkspaceActive({
  businessId,
  membership,
  userFullName,
  userId,
}: AIWorkspaceActiveProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const isOnline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOnlineSnapshot,
    () => true
  );

  const activeConversationId = useAIAssistantStore((state) => state.activeConversationId);
  const setActiveConversationId = useAIAssistantStore(
    (state) => state.setActiveConversationId
  );
  const businessDataEnabled = useAIAssistantStore((state) => state.businessDataEnabled);
  const setBusinessDataEnabled = useAIAssistantStore(
    (state) => state.setBusinessDataEnabled
  );
  const setGenerating = useAIAssistantStore((state) => state.setGenerating);

  const [isDraftNewChat, setIsDraftNewChat] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const deferredSearch = useDeferredValue(searchTerm.trim());
  const [promptDraft, setPromptDraft] = useState("");
  const [streamingTurn, setStreamingTurn] = useState<StreamingTurnState | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const confirmIdempotencyRef = useRef<Map<string, string>>(new Map());
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      setGenerating(false);
    };
  }, [setGenerating]);

  const conversationsQuery = useQuery({
    queryKey: ["assistant-conversations", businessId, deferredSearch],
    queryFn: () =>
      apiClient.assistant.listConversations(businessId, {
        q: deferredSearch || undefined,
        limit: 30,
      }),
    staleTime: 20_000,
  });

  const usageQuery = useQuery({
    queryKey: ["assistant-usage", businessId],
    queryFn: () => apiClient.assistant.getUsage(businessId),
    staleTime: 30_000,
  });

  const dashboardSummaryQuery = useQuery({
    queryKey: ["dashboard", businessId, "assistant-context"],
    queryFn: () => apiClient.dashboard.summary(businessId),
    staleTime: 60_000,
  });

  const resolvedConversationId = useMemo(() => {
    if (activeConversationId) return activeConversationId;
    if (isDraftNewChat) return null;
    return conversationsQuery.data?.conversations[0]?.id ?? null;
  }, [activeConversationId, conversationsQuery.data?.conversations, isDraftNewChat]);

  const conversationQuery = useQuery({
    queryKey: ["assistant-conversation", businessId, resolvedConversationId],
    queryFn: () =>
      apiClient.assistant.getConversation(businessId, resolvedConversationId!),
    enabled: Boolean(resolvedConversationId),
    staleTime: 10_000,
  });

  const isStreamingActive =
    Boolean(streamingTurn) && streamingTurn?.status !== "failed";

  useEffect(() => {
    setGenerating(isStreamingActive);
  }, [isStreamingActive, setGenerating]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView?.({ behavior: "smooth" });
  }, [
    conversationQuery.data?.messages.length,
    streamingTurn?.streamedText,
    streamingTurn?.status,
  ]);

  const archiveMutation = useMutation({
    mutationFn: (conversationId: string) =>
      apiClient.assistant.archiveConversation(businessId, conversationId),
    onSuccess: async (_res, archivedId) => {
      if (resolvedConversationId === archivedId) {
        setActiveConversationId(null);
        setIsDraftNewChat(false);
      }
      await queryClient.invalidateQueries({
        queryKey: ["assistant-conversations", businessId],
      });
      toast({
        title: "Conversation archived",
        variant: "success",
      });
    },
    onError: (error) => {
      toast({
        title: "Could not archive conversation",
        description: formatAssistantErrorMessage(error),
        variant: "error",
      });
    },
  });

  const feedbackMutation = useMutation({
    mutationFn: (vars: {
      conversationId: string;
      messageId: string;
      feedback: "up" | "down" | null;
    }) =>
      apiClient.assistant.updateMessageFeedback(
        businessId,
        vars.conversationId,
        vars.messageId,
        vars.feedback
      ),
    onSuccess: (updatedMsg) => {
      queryClient.setQueryData<BackendAIConversation>(
        ["assistant-conversation", businessId, updatedMsg.conversationId],
        (prev) =>
          prev
            ? {
                ...prev,
                messages: prev.messages.map((m) =>
                  m.id === updatedMsg.id ? updatedMsg : m
                ),
              }
            : prev
      );
    },
    onError: (error) => {
      toast({
        title: "Could not save feedback",
        description: formatAssistantErrorMessage(error),
        variant: "error",
      });
    },
  });

  const applyActionResultToCache = (result: AssistantActionExecutionResult) => {
    queryClient.setQueryData<BackendAIConversation>(
      ["assistant-conversation", businessId, result.action.conversationId],
      (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          confirmations: prev.confirmations.some((c) => c.id === result.action.id)
            ? prev.confirmations.map((c) =>
                c.id === result.action.id ? result.action : c
              )
            : [...prev.confirmations, result.action],
          messages: prev.messages.map((msg) => {
            if (msg.id !== result.action.messageId) return msg;
            const nextStatus =
              result.action.status === "confirmed" ? "success" : msg.status;
            const nextCard =
              result.action.status === "confirmed"
                ? result.resultCard ?? result.action.resultCard ?? msg.resultCard
                : msg.resultCard;
            return {
              ...msg,
              status: nextStatus,
              resultCard: nextCard,
              actions: msg.actions.map((act) =>
                act.actionId === result.action.id
                  ? { ...act, status: result.action.status }
                  : act
              ),
            };
          }),
        };
      }
    );
  };

  const handleConfirmAction = async (actionId: string) => {
    setBusyActionId(actionId);
    let key = confirmIdempotencyRef.current.get(actionId);
    if (!key) {
      key = createIdempotencyKey();
      confirmIdempotencyRef.current.set(actionId, key);
    }

    try {
      const result = await apiClient.assistant.confirmAction(businessId, actionId, {
        idempotencyKey: key,
      });
      applyActionResultToCache(result);
      await invalidateDomainQueriesAfterAction(
        queryClient,
        businessId,
        result.action.conversationId,
        result.entityType ?? result.action.resultEntityType,
        result.entityId ?? result.action.resultEntityId
      );
      toast({
        title: result.resultCard?.title || "Action confirmed & executed",
        description: result.action.summary,
        variant: "success",
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        (error.code === "version_conflict" ||
          error.code === "confirmation_expired" ||
          error.code === "confirmation_already_handled" ||
          error.code === "confirmation_cancelled")
      ) {
        await queryClient.invalidateQueries({
          queryKey: ["assistant-conversation", businessId, resolvedConversationId],
        });
      }
      toast({
        title: "Could not execute action",
        description: formatAssistantErrorMessage(error),
        variant: "error",
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelAction = async (actionId: string) => {
    setBusyActionId(actionId);
    try {
      const result = await apiClient.assistant.cancelAction(businessId, actionId);
      applyActionResultToCache(result);
      await queryClient.invalidateQueries({
        queryKey: ["assistant-conversation", businessId, result.action.conversationId],
      });
      toast({
        title: "Action cancelled",
        description: "No changes were made to your business data.",
      });
    } catch (error) {
      toast({
        title: "Could not cancel action",
        description: formatAssistantErrorMessage(error),
        variant: "error",
      });
    } finally {
      setBusyActionId(null);
    }
  };

  const handleEditConfirmation = async (confirmation: AssistantConfirmation) => {
    const messages = conversationQuery.data?.messages ?? [];
    const confMsgIdx = messages.findIndex((m) => m.id === confirmation.messageId);
    let sourcePrompt = confirmation.summary;
    if (confMsgIdx > 0) {
      for (let i = confMsgIdx - 1; i >= 0; i -= 1) {
        if (messages[i]?.role === "user" && messages[i]?.content.trim()) {
          sourcePrompt = messages[i]!.content;
          break;
        }
      }
    }

    if (confirmation.status === "pending") {
      setBusyActionId(confirmation.id);
      try {
        const result = await apiClient.assistant.cancelAction(
          businessId,
          confirmation.id
        );
        applyActionResultToCache(result);
      } catch (error) {
        toast({
          title: "Could not release pending preview",
          description: formatAssistantErrorMessage(error),
          variant: "warning",
        });
      } finally {
        setBusyActionId(null);
      }
    }

    setPromptDraft(sourcePrompt);
    composerRef.current?.focus();
    toast({
      title: "Ready to edit request",
      description: "Update the details in the message box and resend.",
    });
  };

  const sendPrompt = async (rawPrompt: string) => {
    const trimmed = rawPrompt.trim();
    if (!trimmed || isStreamingActive) return;

    if (!isOnline) {
      toast({
        title: "You are offline",
        description: "Reconnect to the internet to message the AI assistant.",
        variant: "warning",
      });
      return;
    }

    if (usageQuery.data && usageQuery.data.remainingActions <= 0) {
      toast({
        title: "Monthly AI limit reached",
        description: "Upgrade your subscription or wait for your monthly reset.",
        variant: "warning",
      });
      return;
    }

    setPromptDraft("");
    let targetConvId = resolvedConversationId;

    try {
      if (!targetConvId) {
        const created = await apiClient.assistant.createConversation(businessId, {
          title: deriveConversationTitle(trimmed),
        });
        targetConvId = created.id;
        setActiveConversationId(created.id);
        setIsDraftNewChat(false);
        queryClient.setQueryData(
          ["assistant-conversation", businessId, created.id],
          created
        );
        void queryClient.invalidateQueries({
          queryKey: ["assistant-conversations", businessId],
        });
      }
    } catch (error) {
      setPromptDraft(trimmed);
      toast({
        title: "Could not start conversation",
        description: formatAssistantErrorMessage(error),
        variant: "error",
      });
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const tempUserId = `temp-user-${Date.now()}`;

    let latestUserMsgId: string | undefined;
    let latestAssistantMsgId: string | undefined;
    let latestPendingConf: PendingConfirmationStreamData | undefined;
    let receivedTerminal = false;

    setStreamingTurn({
      conversationId: targetConvId,
      tempUserId,
      prompt: trimmed,
      status: "thinking",
      statusLabel: "Understanding your request",
      streamedText: "",
      retryable: true,
    });

    const handleEvent = (event: AssistantSSEEvent) => {
      switch (event.type) {
        case "message.started":
          latestUserMsgId = event.data.userMessageId;
          latestAssistantMsgId = event.data.messageId;
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  userMessageId: event.data.userMessageId,
                  assistantMessageId: event.data.messageId,
                  statusLabel: "Preparing answer",
                }
              : prev
          );
          break;

        case "tool.started":
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  status: "tool_running",
                  activeToolName: event.data.toolName,
                  statusLabel: formatToolDisplayName(event.data.toolName),
                }
              : prev
          );
          break;

        case "tool.preview":
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  previewCard: event.data.resultCard,
                }
              : prev
          );
          break;

        case "confirmation.required":
          latestPendingConf = {
            actionId: event.data.actionId,
            toolName: event.data.toolName,
            summary: event.data.summary,
            resultCard: event.data.resultCard,
            expiresAt: event.data.expiresAt,
          };
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  status: "confirmation_required",
                  previewCard: event.data.resultCard,
                  pendingConfirmation: latestPendingConf,
                }
              : prev
          );
          break;

        case "tool.completed":
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  activeToolName: undefined,
                  statusLabel: "Drafting response",
                  previewCard: event.data.resultCard ?? prev.previewCard,
                }
              : prev
          );
          break;

        case "text.delta":
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  streamedText: prev.streamedText + event.data.delta,
                }
              : prev
          );
          break;

        case "message.completed": {
          receivedTerminal = true;
          const completedMsg = event.data.message;
          const userMsg: BackendAIMessage = {
            id: latestUserMsgId ?? tempUserId,
            conversationId: completedMsg.conversationId,
            role: "user",
            content: trimmed,
            status: "success",
            timestamp: completedMsg.timestamp,
            inputTokens: 0,
            outputTokens: 0,
            estimatedCostMicros: 0,
            latencyMs: 0,
            toolCount: 0,
            actions: [],
            resultCard: null,
            toolCalls: [],
            feedback: null,
          };

          queryClient.setQueryData<BackendAIConversation>(
            ["assistant-conversation", businessId, targetConvId],
            (prev) =>
              mergeTurnIntoConversation(
                prev,
                targetConvId!,
                businessId,
                userId,
                userMsg,
                completedMsg,
                latestPendingConf
              )
          );

          if (event.data.usage) {
            queryClient.setQueryData(["assistant-usage", businessId], event.data.usage);
          }

          setStreamingTurn(null);
          void queryClient.invalidateQueries({
            queryKey: ["assistant-conversation", businessId, targetConvId],
          });
          void queryClient.invalidateQueries({
            queryKey: ["assistant-conversations", businessId],
          });
          void queryClient.invalidateQueries({
            queryKey: ["assistant-usage", businessId],
          });
          break;
        }

        case "error": {
          receivedTerminal = true;
          if (event.data.code === "assistant_quota_exceeded") {
            void queryClient.invalidateQueries({
              queryKey: ["assistant-usage", businessId],
            });
          }
          if (event.data.messageObj) {
            const errMsgObj = event.data.messageObj;
            const userMsg: BackendAIMessage = {
              id: latestUserMsgId ?? tempUserId,
              conversationId: errMsgObj.conversationId,
              role: "user",
              content: trimmed,
              status: "success",
              timestamp: errMsgObj.timestamp,
              inputTokens: 0,
              outputTokens: 0,
              estimatedCostMicros: 0,
              latencyMs: 0,
              toolCount: 0,
              actions: [],
              resultCard: null,
              toolCalls: [],
              feedback: null,
            };
            queryClient.setQueryData<BackendAIConversation>(
              ["assistant-conversation", businessId, targetConvId],
              (prev) =>
                mergeTurnIntoConversation(
                  prev,
                  targetConvId!,
                  businessId,
                  userId,
                  userMsg,
                  errMsgObj
                )
            );
          }
          setStreamingTurn((prev) =>
            prev
              ? {
                  ...prev,
                  assistantMessageId: latestAssistantMsgId,
                  status: "failed",
                  errorCode: event.data.code,
                  errorMessage: event.data.message,
                  retryable: event.data.retryable,
                }
              : prev
          );
          break;
        }
      }
    };

    try {
      await apiClient.assistant.streamMessage(businessId, targetConvId, {
        content: trimmed,
        businessDataEnabled,
        idempotencyKey: createIdempotencyKey(),
        signal: controller.signal,
        onEvent: handleEvent,
      });

      if (!receivedTerminal) {
        setStreamingTurn(null);
        await queryClient.invalidateQueries({
          queryKey: ["assistant-conversation", businessId, targetConvId],
        });
      }
    } catch (error) {
      if (error instanceof ApiError && error.code === "stream_aborted") {
        setStreamingTurn(null);
        void queryClient.invalidateQueries({
          queryKey: ["assistant-conversation", businessId, targetConvId],
        });
        toast({ title: "Generation stopped" });
        return;
      }

      if (
        error instanceof ApiError &&
        (error.code === "assistant_quota_exceeded" ||
          error.code === "plan_limit_exceeded" ||
          error.code === "plan_upgrade_required")
      ) {
        void queryClient.invalidateQueries({
          queryKey: ["assistant-usage", businessId],
        });
        void queryClient.invalidateQueries({
          queryKey: ["subscription", businessId],
        });
      }

      setStreamingTurn((prev) =>
        prev
          ? {
              ...prev,
              status: "failed",
              errorCode: error instanceof ApiError ? error.code : "request_failed",
              errorMessage: formatAssistantErrorMessage(error),
              retryable: true,
            }
          : prev
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  };

  const handleStopStream = () => {
    abortControllerRef.current?.abort();
  };

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    setStreamingTurn(null);
    setIsDraftNewChat(true);
    setActiveConversationId(null);
    setShowMobileHistory(false);
    composerRef.current?.focus();
  };

  const handleSelectConversation = (conversationId: string) => {
    if (conversationId === resolvedConversationId) {
      setShowMobileHistory(false);
      return;
    }
    abortControllerRef.current?.abort();
    setStreamingTurn(null);
    setIsDraftNewChat(false);
    setActiveConversationId(conversationId);
    setShowMobileHistory(false);
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void sendPrompt(promptDraft);
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendPrompt(promptDraft);
    }
  };

  const handleCopyText = async (content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      toast({ title: "Copied to clipboard", variant: "success" });
    } catch {
      toast({ title: "Copy unavailable in this browser", variant: "warning" });
    }
  };

  const conversation = conversationQuery.data;
  const conversations = conversationsQuery.data?.conversations ?? [];
  const usage = usageQuery.data;
  const summary = dashboardSummaryQuery.data;

  const isQuotaExhausted = Boolean(usage && usage.remainingActions <= 0);
  const currency = summary?.currency ?? "INR";

  const confirmationsById = useMemo(() => {
    const map = new Map<string, AssistantConfirmation>();
    for (const c of conversation?.confirmations ?? []) {
      map.set(c.id, c);
    }
    return map;
  }, [conversation?.confirmations]);

  const confirmationsByMessageId = useMemo(() => {
    const map = new Map<string, AssistantConfirmation>();
    for (const c of conversation?.confirmations ?? []) {
      map.set(c.messageId, c);
    }
    return map;
  }, [conversation?.confirmations]);

  const visibleMessages = conversation?.messages ?? [];
  const showOptimisticUser =
    Boolean(streamingTurn) &&
    streamingTurn?.conversationId === resolvedConversationId &&
    !visibleMessages.some(
      (m) =>
        m.id === streamingTurn?.userMessageId || m.id === streamingTurn?.tempUserId
    );
  const showStreamingAssistant =
    Boolean(streamingTurn) &&
    streamingTurn?.conversationId === resolvedConversationId &&
    !(
      streamingTurn?.status === "failed" &&
      streamingTurn?.assistantMessageId &&
      visibleMessages.some((m) => m.id === streamingTurn.assistantMessageId)
    );

  const historySidebarContent = (
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          Conversations
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleNewChat}
          disabled={isStreamingActive}
        >
          <MessageSquarePlus className="size-3.5" aria-hidden="true" />
          New chat
        </Button>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground"
          aria-hidden="true"
        />
        <input
          type="search"
          aria-label="Search conversations"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search chats..."
          className="h-8 w-full rounded-md border border-border-strong bg-background pl-8 pr-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto pr-0.5">
        {conversationsQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
            <Skeleton className="h-12 w-full rounded-lg" />
          </div>
        ) : conversationsQuery.isError ? (
          <ErrorState
            compact
            title="Could not load chats"
            description={formatAssistantErrorMessage(conversationsQuery.error)}
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void conversationsQuery.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : conversations.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-3 text-center text-xs text-muted-foreground">
            {deferredSearch
              ? "No conversations match your search."
              : "Start your first conversation below."}
          </p>
        ) : (
          conversations.map((item) => {
            const isSelected = item.id === resolvedConversationId && !isDraftNewChat;
            return (
              <div
                key={item.id}
                className={cn(
                  "group flex items-start justify-between gap-1.5 rounded-lg border px-2.5 py-2 transition-colors",
                  isSelected
                    ? "border-primary/40 bg-primary-soft/60"
                    : "border-transparent hover:border-border hover:bg-muted/60"
                )}
              >
                <button
                  type="button"
                  onClick={() => handleSelectConversation(item.id)}
                  className="min-w-0 flex-1 text-left"
                >
                  <p className="truncate text-xs font-semibold text-foreground">
                    {item.title || "Untitled conversation"}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {formatDateTime(item.lastMessageAt ?? item.updatedAt)}
                  </p>
                </button>
                <button
                  type="button"
                  aria-label={`Archive ${item.title || "conversation"}`}
                  disabled={archiveMutation.isPending}
                  onClick={() => archiveMutation.mutate(item.id)}
                  className="rounded p-1 text-muted-foreground opacity-70 transition hover:bg-background hover:text-destructive group-hover:opacity-100"
                >
                  <Archive className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="AI Copilot"
        title="AI Business Assistant"
        description="Ask live questions about your sales, dues, inventory, or prepare actions requiring your confirmation."
      >
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="lg:hidden"
          onClick={() => setShowMobileHistory((v) => !v)}
        >
          <History className="size-4" aria-hidden="true" />
          History
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={handleNewChat}
          disabled={isStreamingActive}
        >
          <MessageSquarePlus className="size-4" aria-hidden="true" />
          New chat
        </Button>
      </PageHeader>

      {showMobileHistory ? (
        <Card className="lg:hidden">
          <CardContent className="p-3">{historySidebarContent}</CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)_280px]">
        {/* Conversation History Sidebar */}
        <Card className="hidden h-[calc(100vh-13.5rem)] min-h-[520px] flex-col lg:flex">
          <CardContent className="flex h-full flex-col p-3">
            {historySidebarContent}
          </CardContent>
        </Card>

        {/* Main Chat Thread & Composer */}
        <Card className="flex h-[calc(100vh-13.5rem)] min-h-[520px] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2">
              <span className="inline-flex size-7 items-center justify-center rounded-md bg-primary-soft text-primary">
                <Bot className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">
                  {conversation?.title ?? "New conversation"}
                </p>
                {conversation?.model ? (
                  <p className="text-[11px] text-muted-foreground">
                    Model: {conversation.model}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={businessDataEnabled}
                onClick={() => setBusinessDataEnabled(!businessDataEnabled)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                  businessDataEnabled
                    ? "border-primary/30 bg-primary-soft text-primary"
                    : "border-border bg-card text-muted-foreground"
                )}
              >
                <Database className="size-3" aria-hidden="true" />
                {businessDataEnabled ? "Business data ON" : "Business data paused"}
              </button>
              {isOnline ? (
                <Badge variant="success" dot>
                  Connected
                </Badge>
              ) : (
                <Badge variant="danger" dot>
                  Offline
                </Badge>
              )}
            </div>
          </div>

          {!isOnline ? (
            <div
              role="alert"
              className="flex items-center gap-2 border-b border-destructive/20 bg-danger-soft px-4 py-2 text-xs text-danger"
            >
              <WifiOff className="size-4 shrink-0" aria-hidden="true" />
              <span>
                You are offline. Reconnect to send messages or confirm pending actions.
              </span>
            </div>
          ) : null}

          {isQuotaExhausted ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2 text-xs text-warning-foreground"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden="true" />
                <span>
                  Monthly AI limit reached ({usage?.actionsUsed}/{usage?.actionLimit} actions used).
                  {usage?.periodEnd ? ` Resets on ${formatDate(usage.periodEnd)}.` : ""}
                </span>
              </div>
              <Link
                href="/subscription"
                className="font-semibold text-primary underline underline-offset-2"
              >
                Manage plan
              </Link>
            </div>
          ) : null}

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {resolvedConversationId && conversationQuery.isLoading && !streamingTurn ? (
              <div className="space-y-4" aria-label="Loading conversation">
                <Skeleton className="ml-auto h-14 w-2/3 rounded-xl" />
                <Skeleton className="h-28 w-4/5 rounded-xl" />
                <Skeleton className="ml-auto h-12 w-1/2 rounded-xl" />
              </div>
            ) : resolvedConversationId && conversationQuery.isError ? (
              <ErrorState
                title="Could not load conversation"
                description={formatAssistantErrorMessage(conversationQuery.error)}
                action={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void conversationQuery.refetch()}
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    Retry
                  </Button>
                }
              />
            ) : visibleMessages.length === 0 && !streamingTurn ? (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary">
                  <Sparkles className="size-6" aria-hidden="true" />
                </span>
                <h2 className="text-base font-semibold text-foreground">
                  Ask anything about {membership?.businessName ?? "your business"}
                </h2>
                <p className="mt-1 max-w-md text-xs leading-5 text-muted-foreground">
                  Read answers stream directly from your live ledger, invoices, and stock. Write actions always show a preview card for your confirmation.
                </p>
                <div className="mt-5 flex max-w-xl flex-wrap justify-center gap-2">
                  {SUGGESTED_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={!isOnline || isQuotaExhausted || isStreamingActive}
                      onClick={() => void sendPrompt(item.prompt)}
                      className="rounded-full border border-border-strong bg-card px-3 py-1.5 text-xs font-medium text-foreground transition hover:border-primary/40 hover:bg-primary-soft/50 disabled:opacity-50"
                    >
                      {item.prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                {visibleMessages.map((msg) => {
                  const isUser = msg.role === "user";
                  const linkedActionId = msg.actions.find((a) => a.actionId)?.actionId;
                  const matchedConfirmation =
                    (linkedActionId ? confirmationsById.get(linkedActionId) : undefined) ??
                    confirmationsByMessageId.get(msg.id);
                  const cardToShow =
                    matchedConfirmation?.resultCard ??
                    matchedConfirmation?.previewCard ??
                    msg.resultCard ??
                    null;

                  return (
                    <div
                      key={msg.id}
                      className={cn("flex gap-3", isUser ? "justify-end" : "justify-start")}
                    >
                      {!isUser ? (
                        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                          <Bot className="size-4" aria-hidden="true" />
                        </span>
                      ) : null}

                      <div
                        className={cn(
                          "max-w-[85%] rounded-2xl px-4 py-3 text-sm",
                          isUser
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card text-foreground shadow-xs"
                        )}
                      >
                        {!isUser && msg.toolCalls.length > 0 ? (
                          <div className="mb-2 flex flex-wrap gap-1.5">
                            {msg.toolCalls.map((tc) => (
                              <span
                                key={tc.id}
                                className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                              >
                                <Wrench className="size-3" aria-hidden="true" />
                                {formatToolDisplayName(tc.toolName)}
                              </span>
                            ))}
                          </div>
                        ) : null}

                        {msg.status === "failed" && msg.errorMessage ? (
                          <div className="rounded-md border border-destructive/20 bg-danger-soft px-3 py-2 text-xs text-danger">
                            {msg.errorMessage}
                          </div>
                        ) : null}

                        {msg.content ? (
                          isUser ? (
                            <div className="whitespace-pre-wrap leading-6">
                              {msg.content}
                            </div>
                          ) : (
                            <AssistantMarkdown content={msg.content} />
                          )
                        ) : null}

                        {!isUser && cardToShow ? (
                          <AssistantResultCardView
                            card={cardToShow}
                            confirmation={matchedConfirmation}
                            isBusy={
                              Boolean(matchedConfirmation) &&
                              busyActionId === matchedConfirmation?.id
                            }
                            onConfirm={handleConfirmAction}
                            onCancel={handleCancelAction}
                            onEdit={handleEditConfirmation}
                          />
                        ) : null}

                        <div
                          className={cn(
                            "mt-2 flex items-center justify-between gap-3 text-[11px]",
                            isUser ? "text-primary-foreground/75" : "text-muted-foreground"
                          )}
                        >
                          <span>{formatDateTime(msg.timestamp)}</span>
                          {!isUser ? (
                            <div className="flex items-center gap-1">
                              {msg.content ? (
                                <button
                                  type="button"
                                  aria-label="Copy response"
                                  onClick={() => void handleCopyText(msg.content)}
                                  className="rounded p-1 hover:bg-muted hover:text-foreground"
                                >
                                  <Copy className="size-3" aria-hidden="true" />
                                </button>
                              ) : null}
                              <button
                                type="button"
                                aria-label="Helpful"
                                aria-pressed={msg.feedback === "up"}
                                onClick={() =>
                                  feedbackMutation.mutate({
                                    conversationId: msg.conversationId,
                                    messageId: msg.id,
                                    feedback: msg.feedback === "up" ? null : "up",
                                  })
                                }
                                className={cn(
                                  "rounded p-1 hover:bg-muted",
                                  msg.feedback === "up"
                                    ? "text-success"
                                    : "text-muted-foreground hover:text-foreground"
                                )}
                              >
                                <ThumbsUp className="size-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                aria-label="Not helpful"
                                aria-pressed={msg.feedback === "down"}
                                onClick={() =>
                                  feedbackMutation.mutate({
                                    conversationId: msg.conversationId,
                                    messageId: msg.id,
                                    feedback: msg.feedback === "down" ? null : "down",
                                  })
                                }
                                className={cn(
                                  "rounded p-1 hover:bg-muted",
                                  msg.feedback === "down"
                                    ? "text-danger"
                                    : "text-muted-foreground hover:text-foreground"
                                )}
                              >
                                <ThumbsDown className="size-3" aria-hidden="true" />
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>

                      {isUser ? (
                        <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                          {getInitials(userFullName)}
                        </span>
                      ) : null}
                    </div>
                  );
                })}

                {showOptimisticUser && streamingTurn ? (
                  <div className="flex justify-end gap-3">
                    <div className="max-w-[85%] rounded-2xl bg-primary px-4 py-3 text-sm text-primary-foreground">
                      <div className="whitespace-pre-wrap leading-6">
                        {streamingTurn.prompt}
                      </div>
                    </div>
                    <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
                      {getInitials(userFullName)}
                    </span>
                  </div>
                ) : null}

                {showStreamingAssistant && streamingTurn ? (
                  <div className="flex justify-start gap-3">
                    <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary">
                      <Bot className="size-4" aria-hidden="true" />
                    </span>
                    <div className="max-w-[85%] rounded-2xl border border-border bg-card px-4 py-3 text-sm text-foreground shadow-xs">
                      {streamingTurn.status !== "failed" ? (
                        <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                          <LoaderCircle
                            className="size-3.5 animate-spin text-primary"
                            aria-hidden="true"
                          />
                          <span>{streamingTurn.statusLabel}</span>
                        </div>
                      ) : null}

                      {streamingTurn.streamedText ? (
                        <AssistantMarkdown content={streamingTurn.streamedText} />
                      ) : null}

                      {streamingTurn.previewCard ? (
                        <AssistantResultCardView card={streamingTurn.previewCard} />
                      ) : null}

                      {streamingTurn.status === "failed" && streamingTurn.errorMessage ? (
                        <div className="mt-2 space-y-2 rounded-md border border-destructive/20 bg-danger-soft p-3 text-xs text-danger">
                          <p>{streamingTurn.errorMessage}</p>
                          {streamingTurn.retryable ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => void sendPrompt(streamingTurn.prompt)}
                            >
                              <RefreshCw className="size-3.5" aria-hidden="true" />
                              Retry
                            </Button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            )}
            <div ref={transcriptEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="border-t border-border bg-card p-3"
          >
            <div className="flex items-end gap-2 rounded-xl border border-border-strong bg-background p-2 focus-within:ring-2 focus-within:ring-primary/30">
              <textarea
                ref={composerRef}
                rows={2}
                aria-label="Message AI Business Assistant"
                disabled={!isOnline || isQuotaExhausted || isStreamingActive}
                value={promptDraft}
                onChange={(e) => setPromptDraft(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                placeholder={
                  !isOnline
                    ? "Reconnect to send a message..."
                    : isQuotaExhausted
                      ? "Monthly action limit reached..."
                      : "Ask about unpaid dues, low stock, sales, or prepare an invoice/reminder..."
                }
                className="max-h-36 min-h-11 flex-1 resize-none bg-transparent px-1 py-1 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
              />
              {isStreamingActive ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={handleStopStream}
                >
                  <Square className="size-3.5" aria-hidden="true" />
                  Stop
                </Button>
              ) : (
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!promptDraft.trim() || !isOnline || isQuotaExhausted}
                >
                  <ArrowUp className="size-4" aria-hidden="true" />
                  Send
                </Button>
              )}
            </div>
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              Press Enter to send, Shift+Enter for newline. Write actions always ask confirmation before saving.
            </p>
          </form>
        </Card>

        {/* Context & Quota Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Business context</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Workspace</span>
                <span className="font-semibold text-foreground">
                  {membership?.businessName ?? "Active Business"}
                </span>
              </div>
              {dashboardSummaryQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-full" />
                </div>
              ) : dashboardSummaryQuery.isError ? (
                <p className="text-muted-foreground">
                  Live metrics temporarily unavailable.
                </p>
              ) : summary ? (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Period sales</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatAssistantMinorAmount(summary.grossSalesMinor, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Outstanding dues</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {formatAssistantMinorAmount(summary.outstandingMinor, currency)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Low / out of stock</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {summary.lowStockCount + summary.outOfStockCount} items
                    </span>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Monthly AI usage</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              {usageQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                </div>
              ) : usageQuery.isError ? (
                <p className="text-muted-foreground">
                  Usage details unavailable right now.
                </p>
              ) : usage ? (
                <>
                  <Progress
                    label="Actions used"
                    value={usage.actionsUsed}
                    max={Math.max(usage.actionLimit, 1)}
                    showValue
                    valueLabel={`${usage.actionsUsed} / ${usage.actionLimit}`}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Remaining</span>
                    <Badge
                      variant={
                        usage.remainingActions <= 0
                          ? "danger"
                          : usage.remainingActions <= 10
                            ? "warning"
                            : "primary"
                      }
                    >
                      {usage.remainingActions} left
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Plan</span>
                    <span className="font-medium capitalize text-foreground">
                      {usage.planKey}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Resets</span>
                    <span className="text-foreground">
                      {formatDate(usage.periodEnd)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Tool calls</span>
                    <span className="tabular-nums text-foreground">
                      {usage.toolCallsCount}
                    </span>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
