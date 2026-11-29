"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ClipboardList,
  Clock3,
  PackageCheck,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useMemo } from "react";

import { DataExplorer, StatCard } from "@/components/shared";
import { Button, ErrorState, Skeleton, SkeletonGroup } from "@/components/ui";
import { apiClient, toFrontendOrder } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatApiErrorDescription } from "./order-utils";

export function OrderExplorer() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const ordersQuery = useInfiniteQuery({
    queryKey: ["orders", activeBusinessId],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) => {
      if (!activeBusinessId) {
        throw new Error("No active business selected");
      }
      return apiClient.orders.list(activeBusinessId, {
        limit: 100,
        cursor: pageParam,
      });
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

  const orderRecords = useMemo(() => {
    if (!ordersQuery.data) return [];
    return ordersQuery.data.pages.flatMap((page) => page.orders.map(toFrontendOrder));
  }, [ordersQuery.data]);

  const rows = useMemo(
    () =>
      [...orderRecords]
        .sort((a, b) => b.orderDate.localeCompare(a.orderDate))
        .map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          customer: order.customerName ?? "Customer",
          items: order.items.length,
          total: order.total,
          payment: order.paymentStatus.replaceAll("_", " "),
          status: order.status,
          date: order.orderDate,
        })),
    [orderRecords]
  );

  const customerFilters = useMemo(() => {
    const names = Array.from(
      new Set(orderRecords.map((order) => order.customerName).filter((name): name is string => Boolean(name)))
    ).sort((a, b) => a.localeCompare(b));
    return names.map((name) => ({
      label: name,
      value: name,
      key: "customer",
      groupLabel: "customer",
    }));
  }, [orderRecords]);

  if (!isInitialized || (activeBusinessId && ordersQuery.isPending)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading orders">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton className="h-32" key={index} />
          ))}
        </div>
        <Skeleton className="h-[26rem]" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select or create a business workspace to view and manage orders."
        title="No active business"
      />
    );
  }

  if (ordersQuery.isError) {
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void ordersQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatApiErrorDescription(
          ordersQuery.error,
          "We could not load your orders right now. Please try again."
        )}
        title="Unable to load orders"
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="Order summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard
          icon={ClipboardList}
          label="All orders"
          tone="primary"
          value={String(orderRecords.length)}
        />
        <StatCard
          icon={Clock3}
          label="Pending"
          tone="warning"
          value={String(
            orderRecords.filter((order) => order.status === "pending" || order.status === "draft").length
          )}
        />
        <StatCard
          icon={PackageCheck}
          label="Confirmed"
          tone="info"
          value={String(
            orderRecords.filter(
              (order) => order.status === "confirmed" || order.status === "processing"
            ).length
          )}
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed"
          tone="success"
          value={String(orderRecords.filter((order) => order.status === "completed").length)}
        />
        <StatCard
          icon={XCircle}
          label="Cancelled"
          tone="danger"
          value={String(orderRecords.filter((order) => order.status === "cancelled").length)}
        />
      </section>

      <DataExplorer
        columns={[
          { key: "orderNumber", label: "Order", priority: "primary" },
          { key: "customer", label: "Customer", priority: "secondary" },
          { key: "items", label: "Items", format: "number" },
          { key: "total", label: "Total", format: "currency", align: "right" },
          { key: "payment", label: "Payment", format: "status" },
          { key: "status", label: "Order status", format: "status" },
          { key: "date", label: "Date", format: "date" },
        ]}
        dateFilter={{ key: "date", label: "Order date" }}
        emptyAction={{ label: "Create your first order", href: "/orders/new" }}
        emptyDescription="Create an order to track customer requests, stock reservations and fulfilment."
        emptyTitle="No orders yet"
        filters={[
          { label: "All statuses", value: "all", key: "status", groupLabel: "status" },
          { label: "Draft", value: "draft", key: "status" },
          { label: "Pending", value: "pending", key: "status" },
          { label: "Confirmed", value: "confirmed", key: "status" },
          { label: "Processing", value: "processing", key: "status" },
          { label: "Completed", value: "completed", key: "status" },
          { label: "Cancelled", value: "cancelled", key: "status" },
          { label: "All customers", value: "all", key: "customer", groupLabel: "customer" },
          ...customerFilters,
        ]}
        rows={rows}
        searchKeys={["orderNumber", "customer"]}
        searchPlaceholder="Search order or customer…"
        viewBasePath="/orders"
      />

      {ordersQuery.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            isLoading={ordersQuery.isFetchingNextPage}
            onClick={() => void ordersQuery.fetchNextPage()}
            variant="outline"
          >
            Load more orders
          </Button>
        </div>
      ) : null}
    </div>
  );
}
