"use client";

import { useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Pencil, SlidersHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { StockAdjustmentDialog } from "@/components/inventory/stock-adjustment-dialog";
import { useToast } from "@/components/providers/toast-provider";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui";
import { ApiError, apiClient } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";

export function ProductActions({
  productId,
  productName,
}: {
  productId: string;
  productName: string;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);

  const archiveProduct = async () => {
    if (!activeBusinessId) return;
    setArchiving(true);
    try {
      await apiClient.products.archive(activeBusinessId, productId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["inventory", activeBusinessId] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard", activeBusinessId] }),
      ]);
      setDeleteOpen(false);
      toast({
        title: "Product archived",
        description: `${productName} has been archived while preserving historical invoices and stock logs.`,
        variant: "success",
      });
      router.push("/products");
    } catch (error) {
      toast({
        title: "Could not archive product",
        description:
          error instanceof ApiError
            ? error.message
            : "Please refresh and try again.",
        variant: "error",
      });
    } finally {
      setArchiving(false);
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" leadingIcon={Pencil}>
        <Link href={`/products/${productId}/edit`}>Edit product</Link>
      </Button>
      <StockAdjustmentDialog
        productId={productId}
        trigger={
          <Button type="button" leadingIcon={SlidersHorizontal}>
            Adjust stock
          </Button>
        }
      />
      <Button
        type="button"
        variant="destructive"
        leadingIcon={Trash2}
        onClick={() => setDeleteOpen(true)}
      >
        Archive
      </Button>
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {productName}?</DialogTitle>
            <DialogDescription>
              Archiving removes this item from active product lists while keeping connected invoices, orders, and stock ledger history intact.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteOpen(false)}
              disabled={archiving}
            >
              Keep product
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={archiveProduct}
              disabled={archiving}
            >
              {archiving ? (
                <>
                  <LoaderCircle className="size-4 animate-spin" />
                  Archiving…
                </>
              ) : (
                "Archive product"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
