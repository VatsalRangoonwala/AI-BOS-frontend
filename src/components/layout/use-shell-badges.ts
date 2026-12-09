"use client";

import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { apiClient, toFrontendNotification } from "@/lib/api-client";
import { primaryNavigation, type NavigationItem } from "@/lib/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";
import type { Notification } from "@/types";

function formatBadgeCount(count: number): string | undefined {
  if (count <= 0) return undefined;
  return count > 99 ? "99+" : String(count);
}

export function useShellCounts() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const enabled = Boolean(activeBusinessId);

  const notificationsQuery = useQuery({
    queryKey: ["notifications", activeBusinessId, "shell-preview"],
    queryFn: () =>
      apiClient.notifications.list(activeBusinessId!, { limit: 5 }),
    enabled,
    refetchInterval: 60_000,
    staleTime: 20_000,
  });

  const summaryQuery = useQuery({
    queryKey: ["dashboard", activeBusinessId, "shell-counts"],
    queryFn: () => apiClient.dashboard.summary(activeBusinessId!),
    enabled,
    refetchInterval: 60_000,
    staleTime: 30_000,
  });

  const unreadNotifications = notificationsQuery.data?.unreadCount ?? 0;
  const lowStockAlerts = summaryQuery.data?.stockAlertCount ?? 0;
  const activeOrders = summaryQuery.data?.pendingOrders ?? 0;

  const recentNotifications: Notification[] = useMemo(
    () =>
      (notificationsQuery.data?.notifications ?? []).map(
        toFrontendNotification
      ),
    [notificationsQuery.data]
  );

  return {
    activeBusinessId,
    unreadNotifications,
    lowStockAlerts,
    activeOrders,
    recentNotifications,
    isNotificationsLoading: notificationsQuery.isLoading,
    isNotificationsError: notificationsQuery.isError,
  };
}

export function useLivePrimaryNavigation(): NavigationItem[] {
  const { unreadNotifications, lowStockAlerts, activeOrders } = useShellCounts();

  return useMemo(
    () =>
      primaryNavigation.map((item) => {
        if (item.href === "/inventory") {
          return { ...item, badge: formatBadgeCount(lowStockAlerts) };
        }
        if (item.href === "/orders") {
          return { ...item, badge: formatBadgeCount(activeOrders) };
        }
        if (item.href === "/notifications") {
          return { ...item, badge: formatBadgeCount(unreadNotifications) };
        }
        return item;
      }),
    [activeOrders, lowStockAlerts, unreadNotifications]
  );
}
