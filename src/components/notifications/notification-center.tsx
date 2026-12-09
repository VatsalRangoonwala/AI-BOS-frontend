"use client";

import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Bell,
  BellOff,
  CheckCheck,
  Loader2,
  Package,
  Settings,
  ShoppingCart,
  Trash2,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { useToast } from "@/components/providers/toast-provider";
import { PageHeader } from "@/components/shared";
import {
  Badge,
  Button,
  Card,
  CardContent,
  Checkbox,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonGroup,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import {
  ApiError,
  apiClient,
  toFrontendNotification,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDateTime } from "@/lib/utils";
import type { Notification, NotificationCategory } from "@/types";

type CategoryFilter = "all" | NotificationCategory;

const categoryTabs: Array<{ value: CategoryFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "payments", label: "Payments" },
  { value: "inventory", label: "Inventory" },
  { value: "orders", label: "Orders" },
  { value: "system", label: "System" },
];

const categoryIcons: Record<
  NotificationCategory,
  typeof Bell
> = {
  payments: Wallet,
  inventory: Package,
  orders: ShoppingCart,
  system: Settings,
};

function isSafeInternalHref(href?: string): href is string {
  return Boolean(href && href.startsWith("/") && !href.startsWith("//"));
}

function NotificationSkeletonList() {
  return (
    <SkeletonGroup label="Loading notifications" className="space-y-3">
      {Array.from({ length: 4 }).map((_, idx) => (
        <Skeleton key={idx} className="h-24 w-full rounded-2xl" />
      ))}
    </SkeletonGroup>
  );
}

export function NotificationCenter() {
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const { toast } = useToast();

  const [tab, setTab] = useState<CategoryFilter>("all");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useInfiniteQuery({
    queryKey: [
      "notifications",
      activeBusinessId,
      "list",
      tab,
      unreadOnly ? "unread" : "all",
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      apiClient.notifications.list(activeBusinessId!, {
        category: tab === "all" ? undefined : tab,
        unreadOnly: unreadOnly || undefined,
        limit: 25,
        cursor: pageParam,
      }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(activeBusinessId),
  });

  const invalidateNotifications = async () => {
    if (!activeBusinessId) return;
    await queryClient.invalidateQueries({
      queryKey: ["notifications", activeBusinessId],
    });
  };

  const toggleReadMutation = useMutation({
    mutationFn: ({ id, isRead }: { id: string; isRead: boolean }) =>
      apiClient.notifications.updateReadState(activeBusinessId!, id, isRead),
    onSuccess: async () => {
      await invalidateNotifications();
    },
    onError: (error) => {
      toast({
        title: "Could not update notification",
        description:
          error instanceof ApiError
            ? error.message
            : "Please try again.",
        variant: "error",
      });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: (category?: NotificationCategory) =>
      apiClient.notifications.markAllRead(activeBusinessId!, category),
    onSuccess: async (res) => {
      await invalidateNotifications();
      toast({
        title: "Notifications marked as read",
        description:
          res.updatedCount > 0
            ? `${res.updatedCount} notification${res.updatedCount === 1 ? "" : "s"} updated.`
            : "All matching notifications were already read.",
        variant: "success",
      });
    },
    onError: (error) => {
      toast({
        title: "Failed to mark notifications read",
        description:
          error instanceof ApiError
            ? error.message
            : "Please try again.",
        variant: "error",
      });
    },
  });

  const dismissMutation = useMutation({
    mutationFn: (id: string) =>
      apiClient.notifications.dismiss(activeBusinessId!, id),
    onSuccess: async () => {
      await invalidateNotifications();
      toast({
        title: "Notification dismissed",
        variant: "info",
      });
    },
    onError: (error) => {
      toast({
        title: "Could not dismiss notification",
        description:
          error instanceof ApiError
            ? error.message
            : "Please try again.",
        variant: "error",
      });
    },
  });

  const items: Notification[] = useMemo(
    () =>
      (notificationsQuery.data?.pages ?? []).flatMap((page) =>
        page.notifications.map(toFrontendNotification)
      ),
    [notificationsQuery.data]
  );

  const unreadCount = notificationsQuery.data?.pages[0]?.unreadCount ?? 0;

  if (!isInitialized) {
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Inbox"
          title="Notifications"
          description="Alerts across payments, low stock, orders, and workspace events."
        />
        <NotificationSkeletonList />
      </div>
    );
  }

  if (!activeBusinessId) {
    return (
      <div className="app-page-enter space-y-6">
        <PageHeader
          eyebrow="Inbox"
          title="Notifications"
          description="Alerts across payments, low stock, orders, and workspace events."
        />
        <EmptyState
          icon={Bell}
          title="No active business workspace selected"
          description="Choose or create a business workspace to receive real-time alerts and operational notifications."
          action={{ label: "Create business", href: "/onboarding" }}
        />
      </div>
    );
  }

  return (
    <div className="app-page-enter space-y-6">
      <PageHeader
        eyebrow="Inbox"
        title="Notifications"
        description="Alerts across payments, low stock, orders, and workspace events."
      >
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/settings/notifications">Notification settings</Link>
          </Button>
          <Button
            variant="outline"
            disabled={markAllMutation.isPending || unreadCount === 0}
            onClick={() =>
              markAllMutation.mutate(tab === "all" ? undefined : tab)
            }
          >
            {markAllMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <CheckCheck className="size-4" />
            )}
            Mark all read{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </Button>
        </div>
      </PageHeader>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as CategoryFilter)}
        >
          <TabsList>
            {categoryTabs.map((entry) => (
              <TabsTrigger key={entry.value} value={entry.value}>
                {entry.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>

        <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-sm font-medium">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={unreadOnly}
              onChange={(event) => setUnreadOnly(event.target.checked)}
            />
            <span>Unread only</span>
          </label>
          {unreadCount > 0 ? (
            <Badge variant="primary">{unreadCount}</Badge>
          ) : null}
        </div>
      </div>

      {notificationsQuery.isLoading ? (
        <NotificationSkeletonList />
      ) : notificationsQuery.isError ? (
        <ErrorState
          title="Could not load notifications"
          description={
            notificationsQuery.error instanceof ApiError
              ? notificationsQuery.error.message
              : notificationsQuery.error instanceof Error
                ? notificationsQuery.error.message
                : "Unable to load notifications right now."
          }
          action={
            <Button onClick={() => void notificationsQuery.refetch()}>
              Try again
            </Button>
          }
        />
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="grid place-items-center py-12 text-center">
            <BellOff className="size-8 text-muted-foreground" />
            <p className="mt-3 font-semibold">
              {unreadOnly
                ? "No unread notifications"
                : "No notifications in this category"}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Alerts appear automatically when stock runs low, payments arrive,
              or team events occur.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const CategoryIcon = categoryIcons[item.category] ?? Bell;
            const pendingRow =
              (toggleReadMutation.isPending &&
                toggleReadMutation.variables?.id === item.id) ||
              (dismissMutation.isPending &&
                dismissMutation.variables === item.id);

            return (
              <Card
                key={item.id}
                className={
                  item.isRead
                    ? "opacity-85 transition-opacity"
                    : "border-primary/30 bg-primary-soft/20"
                }
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground">
                      <CategoryIcon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold">{item.title}</p>
                        {!item.isRead ? (
                          <Badge variant="primary">New</Badge>
                        ) : null}
                        <Badge variant="neutral">{item.category}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.description}
                      </p>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {isSafeInternalHref(item.href) ? (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          if (!item.isRead) {
                            toggleReadMutation.mutate({
                              id: item.id,
                              isRead: true,
                            });
                          }
                        }}
                      >
                        <Link href={item.href}>Open</Link>
                      </Button>
                    ) : null}

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pendingRow}
                      onClick={() =>
                        toggleReadMutation.mutate({
                          id: item.id,
                          isRead: !item.isRead,
                        })
                      }
                    >
                      {item.isRead ? "Mark unread" : "Mark read"}
                    </Button>

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={pendingRow}
                      aria-label={`Dismiss ${item.title}`}
                      onClick={() => dismissMutation.mutate(item.id)}
                    >
                      <Trash2 className="size-4 text-muted-foreground" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {notificationsQuery.hasNextPage ? (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                disabled={notificationsQuery.isFetchingNextPage}
                onClick={() => void notificationsQuery.fetchNextPage()}
              >
                {notificationsQuery.isFetchingNextPage ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Loading more...
                  </>
                ) : (
                  "Load more notifications"
                )}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
