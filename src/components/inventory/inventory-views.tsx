"use client";

import {
  AlertTriangle,
  Boxes,
  History,
  PackageCheck,
  PackagePlus,
  PackageX,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";

import { useBusinessProductsQuery } from "@/components/products/product-catalogue";
import { Breadcrumbs, PageHeader, StatCard } from "@/components/shared";
import { Card, CardContent, buttonStyles } from "@/components/ui";
import { formatINR } from "@/lib/utils";
import { InventoryOverviewTable } from "./inventory-overview-table";
import { LowStockList } from "./low-stock-list";
import { StockAdjustmentDialog } from "./stock-adjustment-dialog";

export function InventoryDashboardView() {
  const productsQuery = useBusinessProductsQuery();
  const list = productsQuery.data ?? [];

  const stockValue = list.reduce(
    (total, product) => total + product.currentStock * product.purchasePrice,
    0
  );
  const totalUnits = list.reduce((total, product) => total + product.currentStock, 0);
  const lowStockCount = list.filter((product) => product.stockStatus === "low_stock").length;
  const outOfStockCount = list.filter((product) => product.stockStatus === "out_of_stock").length;

  return (
    <div className="app-page-enter space-y-6 lg:space-y-8">
      <PageHeader
        eyebrow="Stock control"
        title="Inventory"
        description="Monitor every product on hand, surface replenishment risks and keep a traceable adjustment history."
        actions={[
          { label: "Low-stock alerts", href: "/inventory/low-stock", icon: AlertTriangle, variant: "outline" },
          { label: "Adjustment history", href: "/inventory/adjustments", icon: SlidersHorizontal, variant: "outline" },
        ]}
      >
        <StockAdjustmentDialog />
      </PageHeader>

      <section aria-label="Inventory summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Units on hand" value={String(totalUnits)} icon={Boxes} tone="primary" />
        <StatCard label="Inventory value" value={formatINR(stockValue)} icon={PackageCheck} tone="success" />
        <StatCard label="Low-stock products" value={String(lowStockCount)} icon={AlertTriangle} tone="warning" />
        <StatCard label="Out of stock" value={String(outOfStockCount)} icon={PackageX} tone="danger" />
      </section>

      {lowStockCount + outOfStockCount > 0 ? (
        <Card className="border-warning/25 bg-warning-soft/45">
          <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                <AlertTriangle className="size-5" />
              </span>
              <div>
                <p className="font-semibold">{lowStockCount + outOfStockCount} products need attention</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  Review suggested reorder quantities before upcoming sales are affected.
                </p>
              </div>
            </div>
            <Link href="/inventory/low-stock" className={buttonStyles({ variant: "outline" })}>
              Review alerts
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <section aria-labelledby="inventory-products-title" className="space-y-3">
        <div>
          <h2 id="inventory-products-title" className="text-lg font-semibold">
            Product stock
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Purchase-cost valuation and alert thresholds across the catalogue.
          </p>
        </div>
        <InventoryOverviewTable />
      </section>
    </div>
  );
}

export function LowStockPageView() {
  const productsQuery = useBusinessProductsQuery();
  const alertCount = (productsQuery.data ?? []).filter(
    (product) => product.stockStatus !== "in_stock"
  ).length;

  return (
    <div className="app-page-enter space-y-6 lg:space-y-8">
      <div>
        <Breadcrumbs items={[{ label: "Inventory", href: "/inventory" }, { label: "Low-stock alerts" }]} />
        <PageHeader
          eyebrow="Replenishment queue"
          title="Low-stock alerts"
          description={
            productsQuery.isLoading
              ? "Checking stock thresholds across your catalogue…"
              : `${alertCount} product${alertCount === 1 ? "" : "s"} below configured reorder threshold. Prioritise unavailable and fast-moving stock first.`
          }
          actions={[
            { label: "Adjustment history", href: "/inventory/adjustments", icon: History, variant: "outline" },
            { label: "Add product", href: "/products/new", icon: PackagePlus, variant: "outline" },
          ]}
        />
      </div>
      <LowStockList />
    </div>
  );
}
