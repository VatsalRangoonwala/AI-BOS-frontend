"use client";

import { useQuery } from "@tanstack/react-query";
import { Boxes, FolderTree, Package, PackagePlus, RefreshCw } from "lucide-react";
import Link from "next/link";

import { Breadcrumbs, PageHeader, StatCard } from "@/components/shared";
import { Button, buttonStyles, ErrorState, Skeleton } from "@/components/ui";
import { ApiError, apiClient, toFrontendOrder, toFrontendProduct } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatINR } from "@/lib/utils";
import { ProductCatalogue, useBusinessProductsQuery } from "./product-catalogue";
import { ProductForm } from "./product-form";
import { ProductProfile } from "./product-profile";

export function ProductsListView() {
  const productsQuery = useBusinessProductsQuery();
  const list = productsQuery.data ?? [];

  const stockValue = list.reduce(
    (total, product) => total + product.currentStock * product.purchasePrice,
    0
  );
  const alerts = list.filter((product) => product.stockStatus !== "in_stock").length;
  const categories = new Set(list.map((product) => product.category)).size;

  return (
    <div className="app-page-enter space-y-6 lg:space-y-8">
      <PageHeader
        eyebrow="Product catalogue"
        title="Products"
        description="Manage product identifiers, pricing and the stock settings used across the business."
        actions={[{ label: "Add product", href: "/products/new", icon: PackagePlus }]}
      />
      <section aria-label="Product summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total products" value={String(list.length)} icon={Package} />
        <StatCard label="Stock value" value={formatINR(stockValue)} icon={Boxes} tone="success" />
        <StatCard label="Stock alerts" value={String(alerts)} icon={PackagePlus} tone="warning" />
        <StatCard label="Categories" value={String(categories)} icon={FolderTree} tone="info" />
      </section>
      <ProductCatalogue />
    </div>
  );
}

export function ProductDetailView({ productId }: { productId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);

  const productQuery = useQuery({
    queryKey: ["product", activeBusinessId, productId],
    queryFn: () => apiClient.products.get(activeBusinessId!, productId),
    enabled: Boolean(activeBusinessId && productId),
  });

  const movementsQuery = useQuery({
    queryKey: ["product-movements", activeBusinessId, productId],
    queryFn: () => apiClient.products.getMovements(activeBusinessId!, productId, { limit: 50 }),
    enabled: Boolean(activeBusinessId && productId),
  });

  const ordersQuery = useQuery({
    queryKey: ["orders", activeBusinessId, "product-detail"],
    queryFn: () => apiClient.orders.list(activeBusinessId!, { limit: 50 }),
    enabled: Boolean(activeBusinessId && productId),
  });

  if (productQuery.isLoading) {
    return (
      <div className="app-page-enter space-y-6">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (productQuery.isError || !productQuery.data) {
    const err = productQuery.error;
    const isNotFound = err instanceof ApiError && err.status === 404;
    return (
      <div className="app-page-enter space-y-6">
        <Breadcrumbs items={[{ label: "Products", href: "/products" }, { label: "Product" }]} />
        <ErrorState
          title={isNotFound ? "Product not found" : "Could not load product"}
          description={
            err instanceof ApiError
              ? err.message
              : "Unable to load product details from the backend."
          }
          action={
            isNotFound ? (
              <Link href="/products" className={buttonStyles()}>
                Back to products
              </Link>
            ) : (
              <Button onClick={() => void productQuery.refetch()}>
                <RefreshCw className="size-4" />
                Retry
              </Button>
            )
          }
        />
      </div>
    );
  }

  const product = toFrontendProduct(productQuery.data);
  const relatedOrders = (ordersQuery.data?.orders ?? [])
    .map(toFrontendOrder)
    .filter((order) => order.items.some((item) => item.productId === product.id))
    .sort((a, b) => b.orderDate.localeCompare(a.orderDate));

  return (
    <div className="app-page-enter">
      <Breadcrumbs items={[{ label: "Products", href: "/products" }, { label: product.name }]} />
      <ProductProfile
        product={product}
        movements={movementsQuery.data?.movements ?? []}
        orders={relatedOrders}
      />
    </div>
  );
}

export function ProductEditView({ productId }: { productId: string }) {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);

  const productQuery = useQuery({
    queryKey: ["product", activeBusinessId, productId],
    queryFn: () => apiClient.products.get(activeBusinessId!, productId),
    enabled: Boolean(activeBusinessId && productId),
  });

  if (productQuery.isLoading) {
    return (
      <div className="app-page-enter mx-auto max-w-5xl space-y-6">
        <Skeleton className="h-6 w-56" />
        <Skeleton className="h-14 w-72" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }

  if (productQuery.isError || !productQuery.data) {
    const err = productQuery.error;
    return (
      <div className="app-page-enter mx-auto max-w-5xl space-y-6">
        <Breadcrumbs items={[{ label: "Products", href: "/products" }, { label: "Edit" }]} />
        <ErrorState
          title="Could not load product for editing"
          description={err instanceof ApiError ? err.message : "Product may not exist."}
          action={
            <Link href="/products" className={buttonStyles()}>
              Back to products
            </Link>
          }
        />
      </div>
    );
  }

  const product = toFrontendProduct(productQuery.data);

  return (
    <div className="app-page-enter mx-auto max-w-5xl space-y-6">
      <Breadcrumbs
        items={[
          { label: "Products", href: "/products" },
          { label: product.name, href: `/products/${product.id}` },
          { label: "Edit" },
        ]}
      />
      <PageHeader
        eyebrow="Catalogue record"
        title={`Edit ${product.name}`}
        description="Update catalogue, pricing and stock alert settings."
      />
      <ProductForm product={product} />
    </div>
  );
}
