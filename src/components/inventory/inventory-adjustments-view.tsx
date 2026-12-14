"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw, SlidersHorizontal } from "lucide-react";

import { useBusinessProductsQuery } from "@/components/products/product-catalogue";
import { DataExplorer, type DataColumn, type DataRow } from "@/components/shared";
import { Button, Card, CardContent, ErrorState, Skeleton } from "@/components/ui";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { StockAdjustmentDialog } from "./stock-adjustment-dialog";

const typeLabels: Record<string, string> = {
  initial: "Opening stock",
  received: "Received",
  sale: "Sale",
  returned: "Return",
  damage: "Damaged",
  damaged: "Damaged",
  transfer: "Transfer",
  adjustment: "Adjustment",
};

const columns: DataColumn[] = [
  { key: "product", label: "Product", priority: "primary" },
  { key: "date", label: "Date", format: "date", priority: "secondary" },
  { key: "type", label: "Movement" },
  { key: "change", label: "Change", align: "right" },
  { key: "source", label: "Source" },
  { key: "notes", label: "Notes" },
];

export function InventoryAdjustmentsView() {
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const queryClient = useQueryClient();
  const productsQuery = useBusinessProductsQuery();
  const products = productsQuery.data ?? [];

  const movementsQuery = useQuery({
    queryKey: ["inventory-movements", activeBusinessId, products.map((p) => p.id).join(",")],
    queryFn: async (): Promise<DataRow[]> => {
      if (!activeBusinessId || products.length === 0) return [];
      const results = await Promise.all(
        products.slice(0, 50).map(async (product) => {
          const res = await apiClient.products.getMovements(activeBusinessId, product.id, {
            limit: 25,
          });
          return res.movements.map((m) => ({
            id: m.id,
            product: product.name,
            date: m.occurredAt,
            type: typeLabels[m.movementType] ?? m.movementType,
            change: m.quantity > 0 ? `+${m.quantity}` : String(m.quantity),
            source: m.sourceType.replaceAll("_", " "),
            notes: m.notes || "—",
          }));
        })
      );
      return results
        .flat()
        .sort((a, b) => b.date.localeCompare(a.date));
    },
    enabled: Boolean(activeBusinessId) && !productsQuery.isLoading,
    staleTime: 30_000,
  });

  const rows = movementsQuery.data ?? [];

  return (
    <div className="space-y-4">
      <Card className="border-primary/20 bg-primary-soft/40">
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="font-semibold">Inventory audit trail</p>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Every opening balance, invoice deduction, restock, and manual adjustment from your PostgreSQL ledger.
            </p>
          </div>
          <StockAdjustmentDialog
            onAdjusted={() => {
              if (activeBusinessId) {
                void queryClient.invalidateQueries({
                  queryKey: ["inventory-movements", activeBusinessId],
                });
              }
            }}
            trigger={
              <Button type="button" leadingIcon={SlidersHorizontal}>
                New adjustment
              </Button>
            }
          />
        </CardContent>
      </Card>

      {productsQuery.isLoading || movementsQuery.isLoading ? (
        <Skeleton className="h-72 w-full rounded-2xl" />
      ) : movementsQuery.isError ? (
        <ErrorState
          title="Could not load inventory movements"
          description={
            movementsQuery.error instanceof ApiError
              ? movementsQuery.error.message
              : "Please try again."
          }
          action={
            <Button onClick={() => void movementsQuery.refetch()}>
              <RefreshCw className="size-4" />
              Retry
            </Button>
          }
        />
      ) : (
        <DataExplorer
          rows={rows}
          columns={columns}
          searchKeys={["product", "notes", "source", "type"]}
          searchPlaceholder="Search products, movement types or notes…"
          filters={[
            { label: "All movements", value: "all", key: "type" },
            { label: "Opening stock", value: "Opening stock", key: "type" },
            { label: "Received", value: "Received", key: "type" },
            { label: "Sales", value: "Sale", key: "type" },
            { label: "Adjustments", value: "Adjustment", key: "type" },
            { label: "Damaged", value: "Damaged", key: "type" },
          ]}
          pageSize={10}
          emptyTitle="No stock movements"
          emptyDescription="Add a product or record a stock adjustment to see ledger entries."
        />
      )}
    </div>
  );
}
