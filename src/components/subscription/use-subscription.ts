"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { apiClient, type SubscriptionSummary } from "@/lib/api-client";
import { ALIGNED_DEFAULT_PLANS } from "@/lib/subscription-helpers";
import { useAuthStore } from "@/lib/stores/auth-store";

export function subscriptionQueryKey(businessId: string | null) {
  return ["subscription", businessId] as const;
}

export function usePlansQuery() {
  return useQuery({
    queryKey: ["plans", "public"],
    queryFn: () => apiClient.plans.list(),
    staleTime: 5 * 60_000,
    placeholderData: { plans: ALIGNED_DEFAULT_PLANS },
  });
}

export function useSubscriptionSummaryQuery(options?: {
  refetchInterval?: number | false | ((data: SubscriptionSummary | undefined) => number | false);
}) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const refetchIntervalOpt = options?.refetchInterval;

  return useQuery({
    queryKey: subscriptionQueryKey(activeBusinessId),
    queryFn: () => apiClient.subscriptions.get(activeBusinessId!),
    enabled: Boolean(activeBusinessId),
    staleTime: 30_000,
    refetchInterval:
      typeof refetchIntervalOpt === "function"
        ? (query) => refetchIntervalOpt(query.state.data)
        : refetchIntervalOpt,
  });
}

export function useInvalidateSubscription() {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);

  return useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ["plans", "public"] });
    if (activeBusinessId) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: subscriptionQueryKey(activeBusinessId) }),
        queryClient.invalidateQueries({ queryKey: ["assistant-usage", activeBusinessId] }),
      ]);
    }
  }, [activeBusinessId, queryClient]);
}
