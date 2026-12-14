import type { Metadata } from "next";

import { ProductDetailView } from "@/components/products";

type ProductPageProps = { params: Promise<{ productId: string }> };

export const metadata: Metadata = { title: "Product" };

export default async function ProductPage({ params }: ProductPageProps) {
  const { productId } = await params;
  return <ProductDetailView productId={productId} />;
}
