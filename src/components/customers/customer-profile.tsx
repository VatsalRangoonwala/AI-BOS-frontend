import {
  CalendarClock,
  CircleCheck,
  FileText,
  IndianRupee,
  ShoppingBag,
  StickyNote,
  UserRound,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { CustomerActions } from "@/components/customers/customer-actions";
import {
  Badge,
  Card,
  CardContent,
  CurrencyDisplay,
  EmptyState,
  InvoiceStatusBadge,
  OrderStatusBadge,
  PaymentStatusBadge,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  buttonStyles,
} from "@/components/ui";
import { formatDate, formatDateTime, formatINR, getInitials } from "@/lib/utils";
import type { Customer, CustomerLedgerEntry, Invoice, Order, Payment } from "@/types";

type CustomerProfileProps = {
  customer: Customer;
  ledger: CustomerLedgerEntry[];
  invoices: Invoice[];
  orders: Order[];
  payments: Payment[];
  unallocatedCredit?: number;
  overdueAmount?: number;
};

function SummaryCard({
  label,
  value,
  note,
  icon: Icon,
}: {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
}) {
  return (
    <Card>
      <CardContent className="flex items-start gap-3 p-4 sm:p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary">
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-bold tracking-tight tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-muted-foreground">{note}</p>
        </div>
      </CardContent>
    </Card>
  );
}

export function CustomerProfile({
  customer,
  ledger,
  invoices,
  orders,
  payments,
  unallocatedCredit = 0,
  overdueAmount = 0,
}: CustomerProfileProps) {
  const openInvoices = invoices.filter(
    (invoice) =>
      invoice.status !== "draft" && invoice.status !== "cancelled" && invoice.balanceDue > 0
  );
  const hasOverdue =
    overdueAmount > 0 || invoices.some((invoice) => invoice.status === "overdue");
  const reliability = hasOverdue
    ? "Needs follow-up"
    : customer.outstandingBalance > 0
      ? "Usually on time"
      : "Excellent";

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-primary-soft text-lg font-bold text-primary">
              {getInitials(customer.fullName)}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold tracking-tight">{customer.fullName}</h1>
                <Badge dot variant={customer.status === "active" ? "success" : "neutral"}>
                  {customer.status === "active" ? "Active" : "Inactive"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-muted-foreground">
                {customer.mobile}
                {customer.email ? ` · ${customer.email}` : ""}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
                <span>
                  <span className="text-muted-foreground">Outstanding:</span>{" "}
                  <CurrencyDisplay
                    amount={customer.outstandingBalance}
                    className={
                      customer.outstandingBalance > 0
                        ? "font-bold text-danger"
                        : "font-bold text-success"
                    }
                  />
                </span>
                {unallocatedCredit > 0 ? (
                  <Link
                    className="inline-flex items-center rounded-md bg-warning-soft px-2 py-0.5 text-xs font-semibold text-warning hover:underline"
                    href="/payments/history"
                  >
                    {formatINR(unallocatedCredit)} unallocated credit
                  </Link>
                ) : null}
              </div>
            </div>
          </div>
          <CustomerActions
            customerId={customer.id}
            customerName={customer.fullName}
            openInvoices={openInvoices}
            outstandingBalance={customer.outstandingBalance}
          />
        </div>
      </section>

      <Tabs defaultValue="overview">
        <TabsList className="w-full justify-start">
          {[
            ["overview", "Overview"],
            ["ledger", "Ledger"],
            ["invoices", "Invoices"],
            ["orders", "Orders"],
            ["payments", "Payments"],
            ["notes", "Notes"],
          ].map(([value, label]) => (
            <TabsTrigger key={value} value={value}>
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent className="space-y-5" value="overview">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              icon={ShoppingBag}
              label="Total billed"
              note={`${invoices.length} invoices`}
              value={formatINR(customer.totalPurchases)}
            />
            <SummaryCard
              icon={WalletCards}
              label="Total paid"
              note={`${payments.length} payments`}
              value={formatINR(customer.totalPaid)}
            />
            <SummaryCard
              icon={IndianRupee}
              label="Outstanding"
              note={
                overdueAmount > 0
                  ? `${formatINR(overdueAmount)} overdue`
                  : customer.outstandingBalance > 0
                    ? "Follow-up recommended"
                    : "Nothing due"
              }
              value={formatINR(customer.outstandingBalance)}
            />
            <SummaryCard
              icon={CalendarClock}
              label="Last activity"
              note="Latest account transaction"
              value={
                customer.lastTransactionAt
                  ? formatDate(customer.lastTransactionAt, { day: "numeric", month: "short" })
                  : "No activity"
              }
            />
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span
                    className={`grid size-10 place-items-center rounded-xl ${hasOverdue ? "bg-warning-soft text-warning" : "bg-success-soft text-success"}`}
                  >
                    <CircleCheck className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Payment reliability</p>
                    <p className="mt-1 font-semibold">{reliability}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  Calculated from live issued invoice due dates, allocations and recorded payments.
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5 sm:p-6">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 place-items-center rounded-xl bg-info-soft text-info">
                    <UserRound className="size-5" />
                  </span>
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Contact details</p>
                    <p className="mt-1 font-semibold">{customer.city || "Address"}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-6 text-muted-foreground">
                  {customer.address?.line1 ?? "No street address saved"}
                  {customer.address?.city ? `, ${customer.address.city}` : ""}
                  {customer.address?.state ? `, ${customer.address.state}` : ""}
                  {customer.address?.pinCode ? ` ${customer.address.pinCode}` : ""}
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="ledger">
          {ledger.length ? (
            <Card className="overflow-hidden">
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-border bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Transaction</th>
                      <th className="px-4 py-3 text-right">Debit</th>
                      <th className="px-4 py-3 text-right">Credit</th>
                      <th className="px-4 py-3 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.map((entry) => (
                      <tr className="border-b border-border last:border-0" key={entry.id}>
                        <td className="px-4 py-4 text-muted-foreground">
                          {formatDateTime(entry.date)}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium">{entry.description}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {entry.referenceNumber}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-right">
                          {entry.debit ? formatINR(entry.debit) : "—"}
                        </td>
                        <td className="px-4 py-4 text-right text-success">
                          {entry.credit ? formatINR(entry.credit) : "—"}
                        </td>
                        <td className="px-4 py-4 text-right font-semibold">
                          {formatINR(entry.runningBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-border md:hidden">
                {ledger.map((entry) => (
                  <article className="p-4" key={entry.id}>
                    <div className="flex justify-between gap-3">
                      <div>
                        <p className="font-medium">{entry.description}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {entry.referenceNumber} · {formatDateTime(entry.date)}
                        </p>
                      </div>
                      <p className="font-semibold">{formatINR(entry.runningBalance)}</p>
                    </div>
                    <div className="mt-3 flex gap-4 text-xs">
                      <span>Debit {entry.debit ? formatINR(entry.debit) : "—"}</span>
                      <span className="text-success">
                        Credit {entry.credit ? formatINR(entry.credit) : "—"}
                      </span>
                    </div>
                  </article>
                ))}
              </div>
            </Card>
          ) : (
            <EmptyState
              description="Issued invoices and payments will build a chronological ledger automatically."
              icon={FileText}
              title="No ledger entries"
            />
          )}
        </TabsContent>

        <TabsContent value="invoices">
          <RecordList
            empty="No invoices for this customer"
            items={invoices.map((invoice) => ({
              id: invoice.id,
              href: `/invoices/${invoice.id}`,
              title: invoice.invoiceNumber,
              detail: `Issued ${formatDate(invoice.invoiceDate)} · Due ${formatDate(invoice.dueDate)} · Balance ${formatINR(invoice.balanceDue)}`,
              amount: invoice.total,
              badge: <InvoiceStatusBadge status={invoice.status} />,
            }))}
          />
        </TabsContent>

        <TabsContent value="orders">
          <RecordList
            empty="No orders for this customer"
            items={orders.map((order) => ({
              id: order.id,
              href: `/orders/${order.id}`,
              title: order.orderNumber,
              detail: `${order.items.length} item${order.items.length === 1 ? "" : "s"} · ${formatDate(order.orderDate)}`,
              amount: order.total,
              badge: <OrderStatusBadge status={order.status} />,
            }))}
          />
        </TabsContent>

        <TabsContent value="payments">
          <RecordList
            empty="No payments recorded"
            items={payments.map((payment) => {
              const firstInvoiceId =
                payment.invoiceId ?? payment.allocations?.[0]?.invoiceId;
              const allocationHint = payment.invoiceNumber
                ? ` · ${payment.invoiceNumber}`
                : (payment.unallocatedAmount ?? 0) > 0
                  ? " · Unallocated credit"
                  : "";
              return {
                id: payment.id,
                href: firstInvoiceId ? `/invoices/${firstInvoiceId}` : "/payments/history",
                title: payment.paymentNumber ?? payment.referenceNumber ?? "Payment",
                detail: `${payment.method.replaceAll("_", " ")}${allocationHint} · ${formatDateTime(payment.paymentDate)}`,
                amount: payment.amount,
                badge: <PaymentStatusBadge status={payment.status} />,
              };
            })}
          />
        </TabsContent>

        <TabsContent value="notes">
          <Card>
            <CardContent className="p-6">
              <div className="flex gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-warning-soft text-warning">
                  <StickyNote className="size-5" />
                </span>
                <div>
                  <h2 className="font-semibold">Customer notes</h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {customer.notes ?? "No notes have been added for this customer."}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RecordList({
  items,
  empty,
}: {
  items: Array<{
    id: string;
    href: string;
    title: string;
    detail: string;
    amount: number;
    badge: React.ReactNode;
  }>;
  empty: string;
}) {
  if (!items.length) {
    return (
      <EmptyState
        description="New activity will appear here automatically."
        title={empty}
      />
    );
  }
  return (
    <Card className="divide-y divide-border">
      {items.map((item) => (
        <article
          className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center"
          key={item.id}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold">{item.title}</h3>
              {item.badge}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{item.detail}</p>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <CurrencyDisplay amount={item.amount} className="font-bold" />
            <Link className={buttonStyles({ variant: "outline", size: "sm" })} href={item.href}>
              View
            </Link>
          </div>
        </article>
      ))}
    </Card>
  );
}
