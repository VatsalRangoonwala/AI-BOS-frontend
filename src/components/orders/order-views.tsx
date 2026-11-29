"use client";

import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs, PageHeader } from "@/components/shared";
import { Button, EmptyState, ErrorState, Skeleton, SkeletonGroup, buttonStyles } from "@/components/ui";
import {
  ApiError,
  apiClient,
  toFrontendCustomer,
  toFrontendInvoice,
  toFrontendOrder,
  toFrontendProduct,
} from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatDate } from "@/lib/utils";
import { OrderBuilder } from "./order-builder";
import { OrderDetail } from "./order-detail";
import { fetchAllCustomers, fetchAllProducts, formatApiErrorDescription } from "./order-utils";

export function NewOrderView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map((c) => toFrontendCustomer(c));
    },
  });

  const productsQuery = useQuery({
    queryKey: ["products", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllProducts((cursor) =>
        apiClient.products.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map(toFrontendProduct);
    },
  });

  if (!isInitialized || (activeBusinessId && (customersQuery.isPending || productsQuery.isPending))) {
    return (
      <SkeletonGroup className="space-y-5" label="Loading order builder">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace before creating an order."
        title="No active business"
      />
    );
  }

  if (customersQuery.isError || productsQuery.isError) {
    const err = customersQuery.error ?? productsQuery.error;
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void customersQuery.refetch();
              void productsQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatApiErrorDescription(
          err,
          "We could not load customers and products for the order builder."
        )}
        title="Unable to load order form"
      />
    );
  }

  return (
    <OrderBuilder
      customers={customersQuery.data ?? []}
      products={productsQuery.data ?? []}
    />
  );
}

export function OrderDetailView({ orderId }: { orderId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const orderQuery = useQuery({
    queryKey: ["order", activeBusinessId, orderId],
    enabled: Boolean(activeBusinessId && orderId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const backendOrder = await apiClient.orders.get(activeBusinessId, orderId);
      return toFrontendOrder(backendOrder);
    },
  });

  const order = orderQuery.data;

  const customerQuery = useQuery({
    queryKey: ["customer", activeBusinessId, order?.customerId],
    enabled: Boolean(activeBusinessId && order?.customerId),
    queryFn: async () => {
      if (!activeBusinessId || !order?.customerId) return null;
      try {
        const backendCustomer = await apiClient.customers.get(activeBusinessId, order.customerId);
        return toFrontendCustomer(backendCustomer);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
  });

  const invoiceQuery = useQuery({
    queryKey: ["invoice", activeBusinessId, order?.invoiceId],
    enabled: Boolean(activeBusinessId && order?.invoiceId),
    queryFn: async () => {
      if (!activeBusinessId || !order?.invoiceId) return null;
      try {
        const backendInvoice = await apiClient.invoices.get(activeBusinessId, order.invoiceId);
        return toFrontendInvoice(backendInvoice);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) {
          return null;
        }
        throw err;
      }
    },
  });

  if (!isInitialized || (activeBusinessId && orderQuery.isPending)) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading order details">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-20" />
        <Skeleton className="h-80" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to view this order."
        title="No active business"
      />
    );
  }

  if (orderQuery.isError) {
    const err = orderQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to orders", href: "/orders" }}
          description="This order could not be found in the active business workspace."
          title="Order not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => void orderQuery.refetch()}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatApiErrorDescription(err, "We could not load this order.")}
        title="Unable to load order"
      />
    );
  }

  if (!order) return null;

  const customerName = customerQuery.data?.fullName ?? order.customerName ?? "Customer";

  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs items={[{ label: "Orders", href: "/orders" }, { label: order.orderNumber }]} />
        <PageHeader
          description={`${customerName} · Ordered ${formatDate(order.orderDate)}`}
          eyebrow="Order details"
          title={order.orderNumber}
        />
      </div>
      <OrderDetail
        customer={customerQuery.data}
        invoice={invoiceQuery.data ?? undefined}
        order={order}
      />
    </div>
  );
}

export function EditOrderView({ orderId }: { orderId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const isInitialized = useAuthStore((s) => s.isInitialized);

  const orderQuery = useQuery({
    queryKey: ["order", activeBusinessId, orderId],
    enabled: Boolean(activeBusinessId && orderId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      return toFrontendOrder(await apiClient.orders.get(activeBusinessId, orderId));
    },
  });

  const customersQuery = useQuery({
    queryKey: ["customers", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllCustomers((cursor) =>
        apiClient.customers.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map((c) => toFrontendCustomer(c));
    },
  });

  const productsQuery = useQuery({
    queryKey: ["products", activeBusinessId, "all"],
    enabled: Boolean(activeBusinessId),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      if (!activeBusinessId) throw new Error("No active business selected");
      const list = await fetchAllProducts((cursor) =>
        apiClient.products.list(activeBusinessId, { limit: 100, cursor })
      );
      return list.map(toFrontendProduct);
    },
  });

  if (
    !isInitialized ||
    (activeBusinessId &&
      (orderQuery.isPending || customersQuery.isPending || productsQuery.isPending))
  ) {
    return (
      <SkeletonGroup className="space-y-6" label="Loading order editor">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-64" />
      </SkeletonGroup>
    );
  }

  if (!activeBusinessId) {
    return (
      <ErrorState
        description="Select a business workspace to edit this order."
        title="No active business"
      />
    );
  }

  if (orderQuery.isError || customersQuery.isError || productsQuery.isError) {
    const err = orderQuery.error ?? customersQuery.error ?? productsQuery.error;
    if (err instanceof ApiError && err.status === 404) {
      return (
        <EmptyState
          action={{ label: "Back to orders", href: "/orders" }}
          description="This order could not be found in the active business workspace."
          title="Order not found"
        />
      );
    }
    return (
      <ErrorState
        action={
          <Button
            leadingIcon={RefreshCw}
            onClick={() => {
              void orderQuery.refetch();
              void customersQuery.refetch();
              void productsQuery.refetch();
            }}
            variant="outline"
          >
            Try again
          </Button>
        }
        description={formatApiErrorDescription(err, "We could not load this order for editing.")}
        title="Unable to load order"
      />
    );
  }

  const order = orderQuery.data;
  if (!order) return null;

  if (order.status !== "draft" && order.status !== "pending") {
    return (
      <div className="app-page-enter space-y-6">
        <Breadcrumbs
          items={[
            { label: "Orders", href: "/orders" },
            { label: order.orderNumber, href: `/orders/${order.id}` },
            { label: "Edit" },
          ]}
        />
        <EmptyState
          action={
            <Link className={buttonStyles()} href={`/orders/${order.id}`}>
              Back to order details
            </Link>
          }
          description={`Orders in ${order.status} status cannot be edited directly because stock or fulfilment has progressed.`}
          title={`${order.orderNumber} cannot be edited`}
        />
      </div>
    );
  }

  return (
    <div className="app-page-enter space-y-6">
      <div>
        <Breadcrumbs
          items={[
            { label: "Orders", href: "/orders" },
            { label: order.orderNumber, href: `/orders/${order.id}` },
            { label: "Edit" },
          ]}
        />
        <PageHeader
          description="Update customer, line items, discount or notes while the order is draft or pending."
          eyebrow="Order editor"
          title={`Edit ${order.orderNumber}`}
        />
      </div>
      <OrderBuilder
        customers={customersQuery.data ?? []}
        order={order}
        products={productsQuery.data ?? []}
      />
    </div>
  );
}
