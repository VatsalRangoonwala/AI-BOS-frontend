"use client";

import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import { FileText, LoaderCircle, Package, Search, ShoppingBag, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import { apiClient, paiseToRupees } from "@/lib/api-client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { cn, formatINR } from "@/lib/utils";

type SearchGroup = "Customers" | "Products" | "Invoices" | "Orders";
type ResultTone = "neutral" | "success" | "warning" | "danger" | "info";

type SearchResult = {
  id: string;
  group: SearchGroup;
  label: string;
  description: string;
  meta: string;
  href: string;
  icon: LucideIcon;
  tone: ResultTone;
};

const groupOrder: SearchGroup[] = ["Customers", "Products", "Invoices", "Orders"];
const toneClasses: Record<ResultTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};

const humanize = (value: string) =>
  value
    .split("_")
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");

export function GlobalSearch({ inputRef }: { inputRef?: RefObject<HTMLInputElement | null> }) {
  const router = useRouter();
  const activeBusinessId = useAuthStore((s) => s.activeBusinessId);
  const containerRef = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [query]);

  const searchQuery = useQuery({
    queryKey: ["global-search", activeBusinessId, debouncedQuery],
    queryFn: async (): Promise<SearchResult[]> => {
      if (!activeBusinessId) return [];
      const q = debouncedQuery || undefined;
      const limit = q ? 5 : 2;
      const [custRes, prodRes, invRes, ordRes] = await Promise.allSettled([
        apiClient.customers.list(activeBusinessId, { q, limit }),
        apiClient.products.list(activeBusinessId, { q, limit }),
        apiClient.invoices.list(activeBusinessId, { q, limit }),
        apiClient.orders.list(activeBusinessId, { q, limit }),
      ]);

      const items: SearchResult[] = [];

      if (custRes.status === "fulfilled") {
        for (const c of custRes.value.customers) {
          const outstanding = paiseToRupees(c.outstandingMinor);
          items.push({
            id: `customer-${c.id}`,
            group: "Customers",
            label: c.name,
            description: c.phone || c.email || "Customer record",
            meta: outstanding > 0 ? `${formatINR(outstanding)} due` : "Settled",
            href: `/customers/${c.id}`,
            icon: Users,
            tone: outstanding > 0 ? "warning" : "success",
          });
        }
      }

      if (prodRes.status === "fulfilled") {
        for (const p of prodRes.value.products) {
          const isOut = p.onHand <= 0;
          const isLow = !isOut && p.onHand <= p.reorderLevel;
          items.push({
            id: `product-${p.id}`,
            group: "Products",
            label: p.name,
            description: `${p.sku} · ${p.category}`,
            meta: isOut
              ? "Out of stock"
              : isLow
                ? `${p.onHand} left · Low stock`
                : `${p.onHand} in stock`,
            href: `/products/${p.id}`,
            icon: Package,
            tone: isOut ? "danger" : isLow ? "warning" : "success",
          });
        }
      }

      if (invRes.status === "fulfilled") {
        for (const inv of invRes.value.invoices) {
          items.push({
            id: `invoice-${inv.id}`,
            group: "Invoices",
            label: inv.invoiceNumber,
            description: `${inv.customerName || "Customer"} · ${formatINR(paiseToRupees(inv.totalMinor))}`,
            meta: humanize(inv.status),
            href: `/invoices/${inv.id}`,
            icon: FileText,
            tone:
              inv.status === "paid"
                ? "success"
                : inv.status === "overdue"
                  ? "danger"
                  : inv.status === "draft"
                    ? "neutral"
                    : "info",
          });
        }
      }

      if (ordRes.status === "fulfilled") {
        for (const ord of ordRes.value.orders) {
          items.push({
            id: `order-${ord.id}`,
            group: "Orders",
            label: ord.orderNumber,
            description: `${ord.customerName || "Customer"} · ${formatINR(paiseToRupees(ord.totalMinor))}`,
            meta: humanize(ord.status),
            href: `/orders/${ord.id}`,
            icon: ShoppingBag,
            tone:
              ord.status === "completed"
                ? "success"
                : ord.status === "cancelled"
                  ? "danger"
                  : ord.status === "draft"
                    ? "neutral"
                    : "info",
          });
        }
      }

      return items;
    },
    enabled: open && Boolean(activeBusinessId),
    staleTime: 15_000,
  });

  const results = useMemo(() => searchQuery.data ?? [], [searchQuery.data]);
  const groups = useMemo(
    () =>
      groupOrder
        .map((group) => ({
          group,
          results: results
            .map((result, index) => ({ result, index }))
            .filter(({ result }) => result.group === group),
        }))
        .filter((group) => group.results.length > 0),
    [results]
  );

  useEffect(() => {
    function handleOutside(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    }
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, []);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
    setOpen(true);
    setActiveIndex(0);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) =>
        results.length ? Math.min(current + 1, results.length - 1) : -1
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      setActiveIndex((current) =>
        results.length ? (current <= 0 ? results.length - 1 : current - 1) : -1
      );
    } else if (event.key === "Home" && open && results.length) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open && results.length) {
      event.preventDefault();
      setActiveIndex(results.length - 1);
    } else if (event.key === "Enter" && open && activeIndex >= 0) {
      event.preventDefault();
      const result = results[activeIndex];
      if (result) {
        close();
        router.push(result.href);
      }
    }
  }

  return (
    <form
      ref={containerRef}
      role="search"
      className="relative z-50 mx-2 hidden min-w-40 max-w-xl flex-1 md:block"
      onSubmit={(event) => event.preventDefault()}
    >
      <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-surface-muted px-3 text-muted-foreground transition-colors focus-within:border-primary/40 focus-within:bg-card">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Search your business</span>
        <input
          ref={inputRef}
          role="combobox"
          type="search"
          aria-autocomplete="list"
          aria-controls="global-search-results"
          aria-expanded={open}
          aria-activedescendant={
            open && activeIndex >= 0 && results[activeIndex]
              ? `global-search-option-${results[activeIndex].id}`
              : undefined
          }
          autoComplete="off"
          value={query}
          placeholder="Search customers, products, invoices, orders…"
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground"
          onChange={handleChange}
          onFocus={() => {
            setOpen(true);
            setActiveIndex(results.length ? 0 : -1);
          }}
          onKeyDown={handleKeyDown}
        />
        {searchQuery.isFetching ? (
          <LoaderCircle className="size-4 animate-spin text-muted-foreground" />
        ) : (
          <kbd className="hidden rounded-md border border-border-strong bg-card px-1.5 py-0.5 text-[0.65rem] font-medium text-muted-foreground xl:inline-flex">
            Ctrl K
          </kbd>
        )}
      </label>

      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-xl shadow-slate-950/10">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <p className="text-xs font-semibold text-foreground">
              {debouncedQuery ? "Search results" : "Recent business records"}
            </p>
            <p className="text-[0.68rem] text-muted-foreground" aria-live="polite">
              {searchQuery.isFetching && !results.length
                ? "Searching…"
                : `${results.length} ${results.length === 1 ? "result" : "results"}`}
            </p>
          </div>
          <div
            id="global-search-results"
            role="listbox"
            aria-label="Business search results"
            className="max-h-[min(28rem,calc(100vh-7rem))] overflow-y-auto p-2"
          >
            {results.length ? (
              groups.map(({ group, results: groupResults }) => (
                <div
                  role="group"
                  aria-labelledby={`global-search-group-${group.toLowerCase()}`}
                  className="mb-2 last:mb-0"
                  key={group}
                >
                  <p
                    id={`global-search-group-${group.toLowerCase()}`}
                    className="px-2.5 py-1.5 text-[0.68rem] font-bold uppercase tracking-[0.13em] text-muted-foreground"
                  >
                    {group}
                  </p>
                  <div className="space-y-0.5">
                    {groupResults.map(({ result, index }) => (
                      <ResultOption
                        key={result.id}
                        result={result}
                        active={index === activeIndex}
                        onActive={() => setActiveIndex(index)}
                        onSelect={close}
                      />
                    ))}
                  </div>
                </div>
              ))
            ) : searchQuery.isFetching ? (
              <div className="grid place-items-center px-5 py-10 text-center text-xs text-muted-foreground">
                Searching live records…
              </div>
            ) : (
              <div className="grid place-items-center px-5 py-10 text-center">
                <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
                  <Search className="size-5" aria-hidden="true" />
                </span>
                <p className="mt-4 text-sm font-semibold text-foreground">No matching records</p>
                <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">
                  Try a customer name, phone number, SKU, invoice number, or order number.
                </p>
              </div>
            )}
          </div>
          <div className="flex items-center gap-4 border-t border-border bg-muted/35 px-4 py-2 text-[0.68rem] text-muted-foreground">
            <span>
              <kbd className="font-sans font-semibold">↑ ↓</kbd> move
            </span>
            <span>
              <kbd className="font-sans font-semibold">Enter</kbd> open
            </span>
            <span>
              <kbd className="font-sans font-semibold">Esc</kbd> close
            </span>
          </div>
        </div>
      ) : null}
    </form>
  );
}

function ResultOption({
  result,
  active,
  onActive,
  onSelect,
}: {
  result: SearchResult;
  active: boolean;
  onActive: () => void;
  onSelect: () => void;
}) {
  const ResultIcon = result.icon;
  return (
    <Link
      id={`global-search-option-${result.id}`}
      href={result.href}
      role="option"
      tabIndex={-1}
      aria-selected={active}
      className={cn(
        "flex min-h-14 items-center gap-3 rounded-xl px-2.5 py-2 outline-none transition-colors",
        active ? "bg-primary-soft" : "hover:bg-surface-muted"
      )}
      onMouseMove={onActive}
      onFocus={onActive}
      onClick={onSelect}
    >
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          toneClasses[result.tone]
        )}
      >
        <ResultIcon className="size-4" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-foreground">
          {result.label}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {result.description}
        </span>
      </span>
      <span
        className={cn(
          "shrink-0 rounded-full px-2 py-1 text-[0.65rem] font-semibold",
          toneClasses[result.tone]
        )}
      >
        {result.meta}
      </span>
    </Link>
  );
}
