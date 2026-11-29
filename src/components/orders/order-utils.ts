import { ApiError, type BackendCustomer, type BackendProduct } from "@/lib/api-client";

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function formatApiErrorDescription(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "insufficient_stock":
        return "Available stock is insufficient to confirm this order. Review quantities or replenish stock and try again.";
      case "version_conflict":
        return "This order was modified by another session. We refreshed the latest state—please review and try again.";
      case "invalid_order_state":
        return error.message || "This order cannot transition from its current status.";
      case "order_number_exists":
        return "That order number is already in use in this business. Enter a different one or leave blank to auto-generate.";
      case "idempotency_conflict":
        return "This submission conflicted with an earlier request. Please review the current order state.";
      default:
        return error.requestId && error.status >= 500
          ? `${error.message} (Ref: ${error.requestId})`
          : error.message || fallback;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

export async function fetchAllCustomers(
  fetcher: (cursor?: string) => Promise<{ customers: BackendCustomer[]; nextCursor?: string | null }>
): Promise<BackendCustomer[]> {
  const all: BackendCustomer[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await fetcher(cursor);
    all.push(...res.customers);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return all;
}

export async function fetchAllProducts(
  fetcher: (cursor?: string) => Promise<{ products: BackendProduct[]; nextCursor?: string | null }>
): Promise<BackendProduct[]> {
  const all: BackendProduct[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 10; page++) {
    const res = await fetcher(cursor);
    all.push(...res.products);
    if (!res.nextCursor) break;
    cursor = res.nextCursor;
  }
  return all;
}
