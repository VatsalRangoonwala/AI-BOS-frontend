import type { Metadata } from "next";

import { ProductEditView } from "@/components/products";

type EditProductPageProps = { params: Promise<{ productId: string }> };

export const metadata: Metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: EditProductPageProps) {
  const { productId } = await params;
  return <ProductEditView productId={productId} />;
}
