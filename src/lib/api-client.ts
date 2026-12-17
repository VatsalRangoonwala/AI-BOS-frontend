import { z } from "zod";
import type {
  AnalyticsGranularity,
  Business,
  CurrencyCode,
  Customer,
  CustomerLedgerEntry,
  DeliveryChannel,
  DeliveryStatus,
  Invoice,
  InvoiceDeliveryStatus,
  InvoiceStatus,
  Notification,
  NotificationCategory,
  NotificationType,
  Order,
  OrderStatus,
  OutboxStatus,
  Payment,
  PaymentAllocation,
  PaymentMethod,
  PaymentReminder,
  PaymentStatus,
  PaymentTransactionStatus,
  Product,
  ReminderChannel,
  ReminderStatus,
  StockStatus,
  UnitType,
} from "@/types";

const API_PROXY_PREFIX = "/api/backend";
const ACTIVE_BUSINESS_KEY = "aibos_active_business_id";
const CLIENT_REQUEST_TIMEOUT_MS = 15_000;
const CLIENT_STREAM_TIMEOUT_MS = 65_000;

export type ApiErrorDetailValue = string | number | boolean | null;

export interface ApiErrorPayload {
  code: string;
  message: string;
  fieldErrors?: Record<string, string>;
  details?: Record<string, ApiErrorDetailValue>;
  requestId?: string;
}

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;
  readonly details?: Record<string, ApiErrorDetailValue>;
  readonly requestId?: string;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = "ApiError";
    this.status = status;
    this.code = payload.code;
    this.fieldErrors = payload.fieldErrors;
    this.details = payload.details;
    this.requestId = payload.requestId;
  }
}

const backendUserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  fullName: z.string().min(1),
  mobile: z.string().nullable().optional(),
  status: z.enum(["active", "unverified", "suspended"]),
  verifiedAt: z.string().nullable().optional(),
  emailVerifiedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const membershipSchema = z.object({
  businessId: z.string().min(1),
  businessName: z.string().min(1),
  role: z.enum(["owner", "staff", "admin"]),
  status: z.enum(["active", "invited", "suspended"]),
});

const meResponseSchema = z.object({
  user: backendUserSchema,
  memberships: z.array(membershipSchema),
});

const businessSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  legalName: z.string().nullable().optional(),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  timezone: z.string().min(1),
  currency: z.string().min(1),
  invoicePrefix: z.string(),
  invoiceSequence: z.number().int().nonnegative(),
  status: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const memberSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  userId: z.string().min(1),
  role: z.enum(["owner", "staff", "admin"]),
  status: z.enum(["active", "invited", "suspended"]),
  invitedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  user: z.object({
    id: z.string().min(1),
    email: z.string().email(),
    fullName: z.string().min(1),
    status: z.string().min(1),
  }),
});

const pendingInvitationSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  businessName: z.string().min(1),
  role: z.enum(["owner", "staff", "admin"]),
  status: z.enum(["invited"]),
  invitedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

const pendingInvitationListResponseSchema = z.object({
  invitations: z.array(pendingInvitationSchema),
});

const messageSchema = z.object({ message: z.string().optional() });

const sessionItemSchema = z.object({
  id: z.string().min(1),
  deviceInfo: z.string(),
  ipAddress: z.string(),
  isCurrent: z.boolean(),
  lastSeenAt: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
});

const sessionListResponseSchema = z.object({
  sessions: z.array(sessionItemSchema),
});

const revokeOtherSessionsResponseSchema = z.object({
  revokedCount: z.number().int().nonnegative(),
});

const supportTicketSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  ticketNumber: z.string().min(1),
  subject: z.string().min(1),
  category: z.enum(["billing", "account", "invoices", "inventory", "payments", "ai", "technical"]),
  priority: z.enum(["normal", "urgent"]),
  replyEmail: z.string().email(),
  reference: z.string().nullable().optional(),
  description: z.string().min(1),
  attachmentName: z.string().nullable().optional(),
  status: z.enum(["open", "in_progress", "waiting_on_user", "resolved", "closed"]),
  latestResponse: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const supportTicketListResponseSchema = z.object({
  tickets: z.array(supportTicketSchema),
});

const contactInquiryResponseSchema = z.object({
  id: z.string().min(1),
  referenceCode: z.string().min(1),
  createdAt: z.string(),
});
const emptyResponseSchema = z.unknown();

export const backendCustomerSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  name: z.string().min(1),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  archivedAt: z.string().nullable().optional(),
  totalBilledMinor: z.number().default(0),
  totalPaidMinor: z.number().default(0),
  outstandingMinor: z.number().default(0),
  lastTransactionAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const customerListResponseSchema = z.object({
  customers: z.array(backendCustomerSchema),
  nextCursor: z.string().nullable().optional(),
});

export const customerLedgerEntrySchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  customerId: z.string().min(1),
  date: z.string(),
  transactionType: z.enum(["opening_balance", "invoice", "payment", "credit_note"]),
  description: z.string(),
  referenceId: z.string().nullable().optional(),
  referenceNumber: z.string().nullable().optional(),
  debitMinor: z.number(),
  creditMinor: z.number(),
  runningBalanceMinor: z.number(),
});

export const customerLedgerSummarySchema = z.object({
  customerId: z.string().min(1),
  totalBilledMinor: z.number(),
  totalPaidMinor: z.number(),
  allocatedMinor: z.number().default(0),
  unallocatedCreditMinor: z.number().default(0),
  outstandingMinor: z.number(),
  overdueMinor: z.number().default(0),
  currency: z.string(),
  lastTransactionAt: z.string().nullable().optional(),
  entries: z.array(customerLedgerEntrySchema).default([]),
});

export const backendProductSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  name: z.string().min(1),
  sku: z.string().min(1),
  barcode: z.string().nullable().optional(),
  category: z.string().default("General"),
  description: z.string().nullable().optional(),
  unit: z.string().default("unit"),
  salePriceMinor: z.number(),
  costPriceMinor: z.number(),
  currency: z.string().default("INR"),
  taxRateBasisPoints: z.number().default(0),
  reorderLevel: z.number().default(0),
  onHand: z.number().default(0),
  reserved: z.number().default(0),
  archivedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const productListResponseSchema = z.object({
  products: z.array(backendProductSchema),
  nextCursor: z.string().nullable().optional(),
});

export const backendProductInventoryItemSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  sku: z.string().min(1),
  unit: z.string(),
  onHand: z.number(),
  reserved: z.number(),
  available: z.number(),
  reorderLevel: z.number(),
  isLowStock: z.boolean(),
});

export const inventoryListResponseSchema = z.object({
  inventory: z.array(backendProductInventoryItemSchema),
  nextCursor: z.string().nullable().optional(),
});

export const stockMovementSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number(),
  movementType: z.string(),
  sourceType: z.string(),
  sourceId: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  createdBy: z.string().nullable().optional(),
  idempotencyKey: z.string().nullable().optional(),
  occurredAt: z.string(),
  createdAt: z.string(),
});

export const stockMovementsListResponseSchema = z.object({
  movements: z.array(stockMovementSchema),
  nextCursor: z.string().nullable().optional(),
});

export const orderStatusSchema = z.enum([
  "draft",
  "pending",
  "confirmed",
  "processing",
  "completed",
  "cancelled",
]);

export const paymentStatusSchema = z.enum([
  "unpaid",
  "partially_paid",
  "paid",
  "overdue",
  "refunded",
  "failed",
]);

export const backendOrderItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  productName: z.string(),
  sku: z.string(),
  unit: z.string().default("unit"),
  quantity: z.number().int(),
  unitPriceMinor: z.number(),
  discountMinor: z.number().default(0),
  lineTotalMinor: z.number(),
});

export const backendOrderSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  orderNumber: z.string().min(1),
  invoiceId: z.string().nullable().optional(),
  status: orderStatusSchema,
  paymentStatus: paymentStatusSchema,
  subtotalMinor: z.number(),
  discountMinor: z.number(),
  totalMinor: z.number(),
  currency: z.string().default("INR"),
  notes: z.string().nullable().optional(),
  source: z.string().default("web"),
  orderDate: z.string(),
  confirmedAt: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
  cancelledAt: z.string().nullable().optional(),
  version: z.number().int().default(1),
  items: z.array(backendOrderItemSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const orderListResponseSchema = z.object({
  orders: z.array(backendOrderSchema),
  nextCursor: z.string().nullable().optional(),
});

export const invoiceStatusSchema = z.enum([
  "draft",
  "sent",
  "partially_paid",
  "paid",
  "overdue",
  "cancelled",
]);

export const invoiceDeliveryStatusSchema = z.enum([
  "not_sent",
  "sent",
  "delivered",
  "viewed",
  "failed",
]);

export const invoiceShareChannelSchema = z.enum(["link", "email", "whatsapp"]);

export const backendInvoiceItemSchema = z.object({
  id: z.string().min(1),
  productId: z.string().min(1),
  productName: z.string().min(1),
  sku: z.string(),
  unit: z.string().default("unit"),
  quantity: z.number().int(),
  unitPriceMinor: z.number(),
  discountMinor: z.number().default(0),
  taxRateBasisPoints: z.number().int().default(0),
  taxAmountMinor: z.number().default(0),
  lineTotalMinor: z.number(),
});

export const backendInvoiceSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  orderId: z.string().nullable().optional(),
  invoiceNumber: z.string().min(1),
  billingAddress: z.string().nullable().optional(),
  status: invoiceStatusSchema,
  deliveryStatus: invoiceDeliveryStatusSchema,
  invoiceDate: z.string(),
  dueDate: z.string(),
  issuedAt: z.string().nullable().optional(),
  voidedAt: z.string().nullable().optional(),
  reference: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  subtotalMinor: z.number(),
  discountMinor: z.number(),
  taxRateBasisPoints: z.number().int().default(0),
  taxAmountMinor: z.number(),
  totalMinor: z.number(),
  amountPaidMinor: z.number().default(0),
  balanceDueMinor: z.number(),
  currency: z.string().default("INR"),
  pdfFileId: z.string().nullable().optional(),
  version: z.number().int().default(1),
  items: z.array(backendInvoiceItemSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const invoiceListResponseSchema = z.object({
  invoices: z.array(backendInvoiceSchema),
  nextCursor: z.string().nullable().optional(),
});

export const invoiceShareResultSchema = z.object({
  invoiceId: z.string().min(1),
  channel: invoiceShareChannelSchema,
  deliveryStatus: invoiceDeliveryStatusSchema,
  shareUrl: z.string().min(1),
});

export const paymentMethodSchema = z.enum(["cash", "upi", "card", "bank_transfer", "other"]);

export const paymentTransactionStatusSchema = z.enum([
  "pending",
  "completed",
  "failed",
  "refunded",
]);

export const reminderChannelSchema = z.enum(["email", "sms", "whatsapp"]);

export const reminderStatusSchema = z.enum([
  "draft",
  "scheduled",
  "sent",
  "delivered",
  "failed",
  "cancelled",
]);

export const backendPaymentAllocationSchema = z.object({
  id: z.string().min(1),
  paymentId: z.string().min(1),
  invoiceId: z.string().min(1),
  invoiceNumber: z.string().nullable().optional(),
  amountMinor: z.number(),
  createdAt: z.string(),
});

export const backendPaymentSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  paymentNumber: z.string().min(1),
  method: paymentMethodSchema,
  status: paymentTransactionStatusSchema,
  amountMinor: z.number(),
  allocatedMinor: z.number().default(0),
  unallocatedMinor: z.number().default(0),
  currency: z.string().default("INR"),
  reference: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  receivedAt: z.string(),
  recordedBy: z.string().nullable().optional(),
  recordedByName: z.string().nullable().optional(),
  version: z.number().int().default(1),
  allocations: z.array(backendPaymentAllocationSchema).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const paymentListResponseSchema = z.object({
  payments: z.array(backendPaymentSchema),
  nextCursor: z.string().nullable().optional(),
});

export const backendPaymentReminderSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  customerMobile: z.string().nullable().optional(),
  customerEmail: z.string().nullable().optional(),
  invoiceId: z.string().min(1),
  invoiceNumber: z.string().nullable().optional(),
  outstandingMinor: z.number(),
  dueDate: z.string(),
  channel: reminderChannelSchema,
  status: reminderStatusSchema,
  lastSentAt: z.string().nullable().optional(),
  scheduledFor: z.string().nullable().optional(),
  message: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const paymentReminderListResponseSchema = z.object({
  reminders: z.array(backendPaymentReminderSchema),
  nextCursor: z.string().nullable().optional(),
});

export const stockStatusSchema = z.enum(["in_stock", "low_stock", "out_of_stock"]);
export const analyticsGranularitySchema = z.enum(["day", "week", "month"]);

export const analyticsPeriodSchema = z.object({
  from: z.string(),
  to: z.string(),
  previousFrom: z.string(),
  previousTo: z.string(),
  days: z.number().int(),
});

export const analyticsTrendPointSchema = z.object({
  label: z.string(),
  bucketStart: z.string(),
  valueMinor: z.number(),
  previousValueMinor: z.number(),
  collectedMinor: z.number(),
  outstandingMinor: z.number(),
  orderCount: z.number().int(),
  invoiceCount: z.number().int(),
});

export const rankedProductSchema = z.object({
  productId: z.string().min(1),
  name: z.string(),
  sku: z.string(),
  category: z.string(),
  salesMinor: z.number(),
  unitsSold: z.number().int(),
  availableStock: z.number().int(),
  reorderLevel: z.number().int(),
  stockStatus: stockStatusSchema,
});

export const rankedCustomerSchema = z.object({
  customerId: z.string().min(1),
  name: z.string(),
  phone: z.string().nullable().optional(),
  email: z.string().nullable().optional(),
  totalBilledMinor: z.number(),
  totalPaidMinor: z.number(),
  outstandingMinor: z.number(),
  overdueMinor: z.number(),
  orderCount: z.number().int(),
  invoiceCount: z.number().int(),
  lastTransactionAt: z.string().nullable().optional(),
  status: z.string(),
});

export const paymentMethodTotalSchema = z.object({
  method: z.string(),
  amountMinor: z.number(),
  count: z.number().int(),
});

export const recentOrderSummarySchema = z.object({
  id: z.string().min(1),
  orderNumber: z.string(),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  totalMinor: z.number(),
  currency: z.string().default("INR"),
  status: z.string(),
  paymentStatus: z.string(),
  orderDate: z.string(),
});

export const lowStockProductSchema = z.object({
  productId: z.string().min(1),
  name: z.string(),
  sku: z.string(),
  category: z.string(),
  unit: z.string(),
  onHand: z.number().int(),
  reserved: z.number().int(),
  available: z.number().int(),
  reorderLevel: z.number().int(),
  stockStatus: stockStatusSchema,
});

export const outstandingInvoiceSchema = z.object({
  id: z.string().min(1),
  invoiceNumber: z.string(),
  customerId: z.string().min(1),
  customerName: z.string().nullable().optional(),
  dueDate: z.string(),
  totalMinor: z.number(),
  amountPaidMinor: z.number(),
  balanceDueMinor: z.number(),
  currency: z.string().default("INR"),
  status: z.string(),
});

export const dashboardSummarySchema = z.object({
  businessId: z.string().min(1),
  currency: z.string().default("INR"),
  timezone: z.string().default("Asia/Kolkata"),
  period: analyticsPeriodSchema,
  todaySalesMinor: z.number(),
  yesterdaySalesMinor: z.number(),
  todaySalesGrowthPercent: z.number(),
  grossSalesMinor: z.number(),
  previousGrossSalesMinor: z.number(),
  salesGrowthPercent: z.number(),
  collectedMinor: z.number(),
  previousCollectedMinor: z.number(),
  collectedGrowthPercent: z.number(),
  outstandingMinor: z.number(),
  overdueMinor: z.number(),
  overdueInvoiceCount: z.number().int(),
  totalOrders: z.number().int(),
  pendingOrders: z.number().int(),
  completedOrders: z.number().int(),
  totalInvoices: z.number().int(),
  averageOrderValueMinor: z.number(),
  totalCustomers: z.number().int(),
  newCustomers: z.number().int(),
  returningCustomers: z.number().int(),
  inventoryCostValueMinor: z.number(),
  inventoryRetailValueMinor: z.number(),
  lowStockCount: z.number().int(),
  outOfStockCount: z.number().int(),
  stockAlertCount: z.number().int(),
  revenueTrend: z.array(analyticsTrendPointSchema).default([]),
  topProducts: z.array(rankedProductSchema).default([]),
  topCustomers: z.array(rankedCustomerSchema).default([]),
  paymentMethodTotals: z.array(paymentMethodTotalSchema).default([]),
  recentOrders: z.array(recentOrderSummarySchema).default([]),
  lowStockProducts: z.array(lowStockProductSchema).default([]),
  outstandingInvoices: z.array(outstandingInvoiceSchema).default([]),
  insights: z.array(z.string()).default([]),
});

export const categorySalesItemSchema = z.object({
  category: z.string(),
  salesMinor: z.number(),
  unitsSold: z.number().int(),
  sharePercent: z.number(),
});

export const salesAnalyticsSchema = z.object({
  businessId: z.string().min(1),
  currency: z.string().default("INR"),
  timezone: z.string().default("Asia/Kolkata"),
  granularity: analyticsGranularitySchema,
  period: analyticsPeriodSchema,
  grossSalesMinor: z.number(),
  previousGrossSalesMinor: z.number(),
  salesGrowthPercent: z.number(),
  collectedMinor: z.number(),
  previousCollectedMinor: z.number(),
  outstandingMinor: z.number(),
  overdueMinor: z.number(),
  totalOrders: z.number().int(),
  totalInvoices: z.number().int(),
  averageOrderValueMinor: z.number(),
  collectionRatePercent: z.number(),
  trend: z.array(analyticsTrendPointSchema).default([]),
  categoryBreakdown: z.array(categorySalesItemSchema).default([]),
  topProducts: z.array(rankedProductSchema).default([]),
  paymentMethods: z.array(paymentMethodTotalSchema).default([]),
});

export const categoryInventoryItemSchema = z.object({
  category: z.string(),
  productCount: z.number().int(),
  onHand: z.number().int(),
  available: z.number().int(),
  costValueMinor: z.number(),
  retailValueMinor: z.number(),
  lowStockCount: z.number().int(),
  outOfStockCount: z.number().int(),
});

export const inventoryVelocityItemSchema = z.object({
  productId: z.string().min(1),
  name: z.string(),
  sku: z.string(),
  category: z.string(),
  unit: z.string(),
  onHand: z.number().int(),
  reserved: z.number().int(),
  available: z.number().int(),
  reorderLevel: z.number().int(),
  costPriceMinor: z.number(),
  salePriceMinor: z.number(),
  unitsSold: z.number().int(),
  weeklyVelocity: z.number(),
  suggestedReorderQty: z.number().int(),
  stockStatus: stockStatusSchema,
});

export const inventoryAnalyticsSchema = z.object({
  businessId: z.string().min(1),
  currency: z.string().default("INR"),
  period: analyticsPeriodSchema,
  totalProducts: z.number().int(),
  healthyStockCount: z.number().int(),
  lowStockCount: z.number().int(),
  outOfStockCount: z.number().int(),
  fastMovingCount: z.number().int(),
  totalOnHand: z.number().int(),
  totalReserved: z.number().int(),
  totalAvailable: z.number().int(),
  costValueMinor: z.number(),
  retailValueMinor: z.number(),
  byCategory: z.array(categoryInventoryItemSchema).default([]),
  items: z.array(inventoryVelocityItemSchema).default([]),
});

export const customerAcquisitionPointSchema = z.object({
  label: z.string(),
  bucketStart: z.string(),
  newCustomers: z.number().int(),
  returningCustomers: z.number().int(),
});

export const customerAnalyticsSchema = z.object({
  businessId: z.string().min(1),
  currency: z.string().default("INR"),
  timezone: z.string().default("Asia/Kolkata"),
  period: analyticsPeriodSchema,
  totalCustomers: z.number().int(),
  activeCustomers: z.number().int(),
  newCustomers: z.number().int(),
  returningCustomers: z.number().int(),
  totalBilledMinor: z.number(),
  totalPaidMinor: z.number(),
  outstandingMinor: z.number(),
  overdueMinor: z.number(),
  unallocatedCreditMinor: z.number(),
  acquisitionTrend: z.array(customerAcquisitionPointSchema).default([]),
  topCustomers: z.array(rankedCustomerSchema).default([]),
});

export const notificationTypeSchema = z.enum([
  "low_stock_alert",
  "payment_received",
  "payment_overdue",
  "invoice_viewed",
  "order_updated",
  "subscription_alert",
  "team_activity",
  "ai_recommendation",
]);

export const notificationCategorySchema = z.enum([
  "inventory",
  "payments",
  "orders",
  "system",
]);

export const backendNotificationSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  type: notificationTypeSchema,
  category: notificationCategorySchema,
  title: z.string(),
  description: z.string(),
  href: z.string().nullable().optional(),
  entityType: z.string().nullable().optional(),
  entityId: z.string().nullable().optional(),
  isRead: z.boolean(),
  readAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const notificationListResponseSchema = z.object({
  notifications: z.array(backendNotificationSchema).default([]),
  unreadCount: z.number().int().default(0),
  nextCursor: z.string().nullable().optional(),
});

export const markAllNotificationsReadResponseSchema = z.object({
  updatedCount: z.number().int(),
});

export const dismissNotificationResponseSchema = z.object({
  message: z.string(),
});

export const deliveryChannelSchema = z.enum(["email", "whatsapp", "sms"]);
export const deliveryStatusSchema = z.enum([
  "pending",
  "sent",
  "delivered",
  "failed",
  "suppressed",
]);
export const outboxStatusSchema = z.enum([
  "pending",
  "processing",
  "processed",
  "dead_letter",
]);

export const notificationPreferencesSchema = z.object({
  businessId: z.string().min(1),
  emailEnabled: z.boolean(),
  smsEnabled: z.boolean(),
  whatsappEnabled: z.boolean(),
  paymentRemindersEnabled: z.boolean(),
  stockAlertsEnabled: z.boolean(),
  orderUpdatesEnabled: z.boolean(),
  weeklySummaryEnabled: z.boolean(),
  notificationEmail: z.string().nullable(),
  whatsappPhone: z.string().nullable(),
  smsPhone: z.string().nullable(),
  whatsappOptedIn: z.boolean(),
  whatsappOptedInAt: z.string().nullable().optional(),
  updatedAt: z.string(),
});

export const notificationDeliverySchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  outboxEventId: z.string().nullable().optional(),
  sourceType: z.string(),
  sourceId: z.string().nullable().optional(),
  channel: deliveryChannelSchema,
  template: z.string(),
  destinationMasked: z.string(),
  consentSource: z.string(),
  status: deliveryStatusSchema,
  provider: z.string(),
  providerMessageId: z.string().nullable().optional(),
  attempts: z.number().int(),
  lastError: z.string().nullable().optional(),
  sentAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const notificationDeliveryListResponseSchema = z.object({
  deliveries: z.array(notificationDeliverySchema).default([]),
  nextCursor: z.string().nullable().optional(),
});

export const outboxEventSummarySchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  aggregateType: z.string(),
  aggregateId: z.string(),
  eventType: z.string(),
  status: outboxStatusSchema,
  attempts: z.number().int(),
  lastError: z.string().nullable().optional(),
  availableAt: z.string(),
  lockedAt: z.string().nullable().optional(),
  processedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const outboxEventListResponseSchema = z.object({
  events: z.array(outboxEventSummarySchema).default([]),
  nextCursor: z.string().nullable().optional(),
});

export const aiMessageRoleSchema = z.enum(["user", "assistant", "system", "tool"]);

export const aiMessageStatusSchema = z.enum([
  "sending",
  "thinking",
  "tool_running",
  "confirmation_required",
  "success",
  "failed",
  "usage_limit_reached",
]);

export const aiActionTypeSchema = z.enum([
  "confirm",
  "edit",
  "cancel",
  "navigate",
  "regenerate",
  "copy",
]);

export const aiResultCardTypeSchema = z.enum([
  "invoice",
  "analytics",
  "inventory",
  "customer",
  "payment",
  "order",
]);

export const aiToolModeSchema = z.enum(["read", "write"]);

export const aiToolAuthorizationStatusSchema = z.enum([
  "allowed",
  "denied",
  "validation_failed",
]);

export const aiConfirmationStatusSchema = z.enum([
  "not_required",
  "pending",
  "confirmed",
  "cancelled",
  "expired",
  "failed",
]);

export const aiToolExecutionStatusSchema = z.enum([
  "pending",
  "completed",
  "previewed",
  "denied",
  "failed",
]);

export const aiActionSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  type: aiActionTypeSchema,
  href: z.string().nullable().optional(),
  requiresConfirmation: z.boolean().optional(),
  actionId: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  expiresAt: z.string().nullable().optional(),
});

export const aiResultCardFieldSchema = z.object({
  label: z.string(),
  value: z
    .union([z.string(), z.number(), z.boolean(), z.null()])
    .transform((v) => (v === null ? "" : v)),
});

export const aiResultCardSchema = z.object({
  type: aiResultCardTypeSchema,
  title: z.string(),
  summary: z.string(),
  relatedEntityId: z.string().nullable().optional(),
  fields: z
    .array(aiResultCardFieldSchema)
    .nullish()
    .transform((v) => v ?? []),
});

export const assistantToolCallSummarySchema = z.object({
  id: z.string().min(1),
  toolName: z.string().min(1),
  mode: aiToolModeSchema,
  authorizationStatus: aiToolAuthorizationStatusSchema,
  confirmationStatus: aiConfirmationStatusSchema,
  executionStatus: aiToolExecutionStatusSchema,
  durationMs: z.number().int(),
  errorCode: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const assistantConfirmationSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  messageId: z.string().min(1),
  toolName: z.string().min(1),
  entityType: z.string().nullable().optional(),
  entityId: z.string().nullable().optional(),
  expectedVersion: z.number().int().nullable().optional(),
  summary: z.string(),
  previewCard: aiResultCardSchema,
  status: aiConfirmationStatusSchema,
  expiresAt: z.string(),
  confirmedAt: z.string().nullable().optional(),
  cancelledAt: z.string().nullable().optional(),
  resultEntityType: z.string().nullable().optional(),
  resultEntityId: z.string().nullable().optional(),
  resultCard: aiResultCardSchema.nullable().optional(),
  failureReason: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const aiMessageFeedbackSchema = z
  .enum(["up", "down"])
  .nullish()
  .transform((v) => v ?? null);

export const backendAIMessageSchema = z.object({
  id: z.string().min(1),
  conversationId: z.string().min(1),
  role: aiMessageRoleSchema,
  content: z.string(),
  status: aiMessageStatusSchema,
  timestamp: z.string(),
  model: z.string().nullable().optional(),
  providerRequestId: z.string().nullable().optional(),
  inputTokens: z.number().int().default(0),
  outputTokens: z.number().int().default(0),
  estimatedCostMicros: z.number().int().default(0),
  latencyMs: z.number().int().default(0),
  toolCount: z.number().int().default(0),
  actions: z
    .array(aiActionSchema)
    .nullish()
    .transform((v) => v ?? []),
  resultCard: aiResultCardSchema.nullable().optional(),
  toolCalls: z
    .array(assistantToolCallSummarySchema)
    .nullish()
    .transform((v) => v ?? []),
  feedback: aiMessageFeedbackSchema,
  errorCode: z.string().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
});

export const assistantUsageSchema = z.object({
  businessId: z.string().min(1),
  periodKey: z.string(),
  periodStart: z.string(),
  periodEnd: z.string(),
  planKey: z.string(),
  actionLimit: z.number().int(),
  actionsUsed: z.number().int(),
  remainingActions: z.number().int(),
  callsCount: z.number().int(),
  inputTokens: z.number().int(),
  outputTokens: z.number().int(),
  estimatedCostMicros: z.number().int(),
  toolCallsCount: z.number().int(),
  errorsCount: z.number().int(),
  lastErrorAt: z.string().nullable().optional(),
});

export const aiConversationSummarySchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  userId: z.string().min(1),
  title: z.string(),
  model: z.string(),
  lastMessageAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  archivedAt: z.string().nullable().optional(),
});

export const aiConversationSchema = aiConversationSummarySchema.extend({
  messages: z
    .array(backendAIMessageSchema)
    .nullish()
    .transform((v) => v ?? []),
  confirmations: z
    .array(assistantConfirmationSchema)
    .nullish()
    .transform((v) => v ?? []),
  usage: assistantUsageSchema.nullable().optional(),
});

export const conversationListResponseSchema = z.object({
  conversations: z
    .array(aiConversationSummarySchema)
    .nullish()
    .transform((v) => v ?? []),
  nextCursor: z.string().nullable().optional(),
});

export const archiveConversationResponseSchema = z.object({
  id: z.string().min(1),
  archivedAt: z.string(),
});

export const assistantActionExecutionResultSchema = z.object({
  action: assistantConfirmationSchema,
  resultCard: aiResultCardSchema.nullable().optional(),
  entityType: z.string().nullable().optional(),
  entityId: z.string().nullable().optional(),
});

const assistantSseBaseFields = {
  conversationId: z.string().optional(),
  messageId: z.string().optional(),
  requestId: z.string().optional(),
  timestamp: z.string().optional(),
};

export const assistantSseMessageStartedSchema = z.object({
  ...assistantSseBaseFields,
  userMessageId: z.string().min(1),
  model: z.string(),
});

export const assistantSseTextDeltaSchema = z.object({
  ...assistantSseBaseFields,
  delta: z.string(),
});

export const assistantSseToolStartedSchema = z.object({
  ...assistantSseBaseFields,
  toolCallId: z.string(),
  toolName: z.string(),
  mode: aiToolModeSchema,
});

export const assistantSseToolPreviewSchema = z.object({
  ...assistantSseBaseFields,
  toolCallId: z.string(),
  toolName: z.string(),
  actionId: z.string().min(1),
  summary: z.string(),
  resultCard: aiResultCardSchema,
  expiresAt: z.string(),
});

export const assistantSseConfirmationRequiredSchema = z.object({
  ...assistantSseBaseFields,
  actionId: z.string().min(1),
  toolName: z.string(),
  summary: z.string(),
  resultCard: aiResultCardSchema,
  actions: z
    .array(aiActionSchema)
    .nullish()
    .transform((v) => v ?? []),
  expiresAt: z.string(),
});

export const assistantSseToolCompletedSchema = z.object({
  ...assistantSseBaseFields,
  toolCallId: z.string(),
  toolName: z.string(),
  status: aiToolExecutionStatusSchema,
  durationMs: z.number().int(),
  resultCard: aiResultCardSchema.nullable().optional(),
});

export const assistantSseMessageCompletedSchema = z.object({
  ...assistantSseBaseFields,
  message: backendAIMessageSchema,
  usage: assistantUsageSchema.nullable().optional(),
});

export const assistantSseErrorSchema = z.object({
  ...assistantSseBaseFields,
  code: z.string(),
  message: z.string(),
  retryable: z.boolean().default(false),
  messageObj: backendAIMessageSchema.nullable().optional(),
});

export type BackendUser = z.infer<typeof backendUserSchema>;
export type UserBusinessMembership = z.infer<typeof membershipSchema>;
export type MeResponseData = z.infer<typeof meResponseSchema>;
export type BusinessData = z.infer<typeof businessSchema>;
export type MemberDetail = z.infer<typeof memberSchema>;
export type PendingInvitation = z.infer<typeof pendingInvitationSchema>;
export type PendingInvitationListResponse = z.infer<typeof pendingInvitationListResponseSchema>;
export type BackendCustomer = z.infer<typeof backendCustomerSchema>;
export type CustomerListResponse = z.infer<typeof customerListResponseSchema>;
export type BackendCustomerLedgerEntry = z.infer<typeof customerLedgerEntrySchema>;
export type CustomerLedgerSummary = z.infer<typeof customerLedgerSummarySchema>;
export type BackendProduct = z.infer<typeof backendProductSchema>;
export type ProductListResponse = z.infer<typeof productListResponseSchema>;
export type BackendInventoryItem = z.infer<typeof backendProductInventoryItemSchema>;
export type InventoryListResponse = z.infer<typeof inventoryListResponseSchema>;
export type BackendStockMovement = z.infer<typeof stockMovementSchema>;
export type BackendOrderItem = z.infer<typeof backendOrderItemSchema>;
export type BackendOrder = z.infer<typeof backendOrderSchema>;
export type OrderListResponse = z.infer<typeof orderListResponseSchema>;
export type BackendInvoiceItem = z.infer<typeof backendInvoiceItemSchema>;
export type BackendInvoice = z.infer<typeof backendInvoiceSchema>;
export type InvoiceListResponse = z.infer<typeof invoiceListResponseSchema>;
export type InvoiceShareChannel = z.infer<typeof invoiceShareChannelSchema>;
export type InvoiceShareResult = z.infer<typeof invoiceShareResultSchema>;
export type BackendPaymentAllocation = z.infer<typeof backendPaymentAllocationSchema>;
export type BackendPayment = z.infer<typeof backendPaymentSchema>;
export type PaymentListResponse = z.infer<typeof paymentListResponseSchema>;
export type BackendPaymentReminder = z.infer<typeof backendPaymentReminderSchema>;
export type PaymentReminderListResponse = z.infer<typeof paymentReminderListResponseSchema>;
export type AnalyticsPeriod = z.infer<typeof analyticsPeriodSchema>;
export type AnalyticsTrendPoint = z.infer<typeof analyticsTrendPointSchema>;
export type RankedProduct = z.infer<typeof rankedProductSchema>;
export type RankedCustomer = z.infer<typeof rankedCustomerSchema>;
export type PaymentMethodTotal = z.infer<typeof paymentMethodTotalSchema>;
export type RecentOrderSummary = z.infer<typeof recentOrderSummarySchema>;
export type LowStockProduct = z.infer<typeof lowStockProductSchema>;
export type OutstandingInvoice = z.infer<typeof outstandingInvoiceSchema>;
export type DashboardSummaryData = z.infer<typeof dashboardSummarySchema>;
export type CategorySalesItem = z.infer<typeof categorySalesItemSchema>;
export type SalesAnalyticsData = z.infer<typeof salesAnalyticsSchema>;
export type CategoryInventoryItem = z.infer<typeof categoryInventoryItemSchema>;
export type InventoryVelocityItem = z.infer<typeof inventoryVelocityItemSchema>;
export type InventoryAnalyticsData = z.infer<typeof inventoryAnalyticsSchema>;
export type CustomerAcquisitionPoint = z.infer<typeof customerAcquisitionPointSchema>;
export type CustomerAnalyticsData = z.infer<typeof customerAnalyticsSchema>;
export type BackendNotification = z.infer<typeof backendNotificationSchema>;
export type NotificationListResponse = z.infer<typeof notificationListResponseSchema>;
export type MarkAllNotificationsReadResponse = z.infer<
  typeof markAllNotificationsReadResponseSchema
>;
export type DismissNotificationResponse = z.infer<
  typeof dismissNotificationResponseSchema
>;
export type NotificationPreferencesData = z.infer<
  typeof notificationPreferencesSchema
>;
export type NotificationDeliveryData = z.infer<typeof notificationDeliverySchema>;
export type NotificationDeliveryListResponse = z.infer<
  typeof notificationDeliveryListResponseSchema
>;
export type OutboxEventData = z.infer<typeof outboxEventSummarySchema>;
export type OutboxEventListResponse = z.infer<typeof outboxEventListResponseSchema>;
export type BackendAIAction = z.infer<typeof aiActionSchema>;
export type BackendAIResultCard = z.infer<typeof aiResultCardSchema>;
export type AssistantToolCallSummary = z.infer<typeof assistantToolCallSummarySchema>;
export type AssistantConfirmationStatus = z.infer<typeof aiConfirmationStatusSchema>;
export type AssistantConfirmation = z.infer<typeof assistantConfirmationSchema>;
export type BackendAIMessageStatus = z.infer<typeof aiMessageStatusSchema>;
export type BackendAIMessage = z.infer<typeof backendAIMessageSchema>;
export type AssistantUsage = z.infer<typeof assistantUsageSchema>;
export type AIConversationSummary = z.infer<typeof aiConversationSummarySchema>;
export type BackendAIConversation = z.infer<typeof aiConversationSchema>;
export type ConversationListResponse = z.infer<typeof conversationListResponseSchema>;
export type ArchiveConversationResponse = z.infer<typeof archiveConversationResponseSchema>;
export type AssistantActionExecutionResult = z.infer<
  typeof assistantActionExecutionResultSchema
>;

export type AssistantSSEEvent =
  | { id?: string; type: "message.started"; data: z.infer<typeof assistantSseMessageStartedSchema> }
  | { id?: string; type: "text.delta"; data: z.infer<typeof assistantSseTextDeltaSchema> }
  | { id?: string; type: "tool.started"; data: z.infer<typeof assistantSseToolStartedSchema> }
  | { id?: string; type: "tool.preview"; data: z.infer<typeof assistantSseToolPreviewSchema> }
  | {
      id?: string;
      type: "confirmation.required";
      data: z.infer<typeof assistantSseConfirmationRequiredSchema>;
    }
  | { id?: string; type: "tool.completed"; data: z.infer<typeof assistantSseToolCompletedSchema> }
  | {
      id?: string;
      type: "message.completed";
      data: z.infer<typeof assistantSseMessageCompletedSchema>;
    }
  | { id?: string; type: "error"; data: z.infer<typeof assistantSseErrorSchema> };

export const planEntitlementsSchema = z.object({
  monthlyInvoicesLimit: z.number().int(),
  monthlyAiActionsLimit: z.number().int(),
  maxTeamMembers: z.number().int(),
  monthlyWhatsappLimit: z.number().int(),
  whatsappEnabled: z.boolean(),
  aiReportsEnabled: z.boolean(),
  advancedAnalyticsEnabled: z.boolean(),
  teamManagementEnabled: z.boolean(),
});

export const planSchema = z.object({
  id: z.string().min(1),
  planKey: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  billingInterval: z.enum(["none", "month", "year"]),
  priceMinor: z.number().int(),
  currency: z.string().min(1),
  provider: z.string().min(1),
  providerPlanId: z.string().nullable().optional(),
  entitlements: planEntitlementsSchema,
  isActive: z.boolean(),
});

export const planListResponseSchema = z.object({
  plans: z.array(planSchema),
});

export const subscriptionStatusSchema = z.enum([
  "created",
  "authenticated",
  "active",
  "pending",
  "halted",
  "cancelled",
  "completed",
  "expired",
]);

export const backendSubscriptionSchema = z.object({
  id: z.string().min(1),
  businessId: z.string().min(1),
  planId: z.string().min(1),
  planKey: z.string().min(1),
  provider: z.string().min(1),
  providerCustomerId: z.string().nullable().optional(),
  providerSubscriptionId: z.string().nullable().optional(),
  providerPaymentId: z.string().nullable().optional(),
  checkoutUrl: z.string().nullable().optional(),
  status: subscriptionStatusSchema,
  totalCount: z.number().int(),
  paidCount: z.number().int(),
  currentPeriodStart: z.string().nullable().optional(),
  currentPeriodEnd: z.string().nullable().optional(),
  cancelAtPeriodEnd: z.boolean(),
  cancelledAt: z.string().nullable().optional(),
  version: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const usageMetricSchema = z.object({
  metric: z.string().min(1),
  consumed: z.number().int(),
  limit: z.number().int(),
  unlimited: z.boolean(),
});

export const subscriptionUsageSnapshotSchema = z.object({
  periodKey: z.string().min(1),
  invoicesIssued: usageMetricSchema,
  aiActions: usageMetricSchema,
  whatsappMessages: usageMetricSchema,
  teamMembers: usageMetricSchema,
});

export const billingHistoryItemSchema = z.object({
  id: z.string().min(1),
  planKey: z.string().min(1),
  planName: z.string().min(1),
  billingInterval: z.enum(["none", "month", "year"]),
  priceMinor: z.number().int(),
  currency: z.string().min(1),
  provider: z.string().min(1),
  providerSubscriptionId: z.string().nullable().optional(),
  providerPaymentId: z.string().nullable().optional(),
  status: subscriptionStatusSchema,
  paidCount: z.number().int(),
  totalCount: z.number().int(),
  currentPeriodStart: z.string().nullable().optional(),
  currentPeriodEnd: z.string().nullable().optional(),
  cancelAtPeriodEnd: z.boolean(),
  cancelledAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const subscriptionSummarySchema = z.object({
  effectivePlanKey: z.string().min(1),
  subscription: backendSubscriptionSchema.nullable().optional(),
  pendingCheckout: backendSubscriptionSchema.nullable().optional(),
  plan: planSchema,
  entitlements: planEntitlementsSchema,
  usage: subscriptionUsageSnapshotSchema,
  history: z.array(billingHistoryItemSchema).default([]),
});

export const subscriptionCheckoutPayloadSchema = z.object({
  provider: z.string().min(1),
  keyId: z.string().nullable().optional(),
  subscriptionId: z.string().min(1),
  shortUrl: z.string().nullable().optional(),
});

export const subscriptionCheckoutResultSchema = z.object({
  subscription: backendSubscriptionSchema,
  plan: planSchema,
  checkout: subscriptionCheckoutPayloadSchema,
});

export type PlanEntitlements = z.infer<typeof planEntitlementsSchema>;
export type Plan = z.infer<typeof planSchema>;
export type PlanListResponse = z.infer<typeof planListResponseSchema>;
export type BackendSubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;
export type BackendSubscription = z.infer<typeof backendSubscriptionSchema>;
export type UsageMetric = z.infer<typeof usageMetricSchema>;
export type SubscriptionUsageSnapshot = z.infer<typeof subscriptionUsageSnapshotSchema>;
export type BillingHistoryItem = z.infer<typeof billingHistoryItemSchema>;
export type SubscriptionSummary = z.infer<typeof subscriptionSummarySchema>;
export type SessionItem = z.infer<typeof sessionItemSchema>;
export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;
export type RevokeOtherSessionsResponse = z.infer<typeof revokeOtherSessionsResponseSchema>;
export type SupportTicket = z.infer<typeof supportTicketSchema>;
export type SupportTicketListResponse = z.infer<typeof supportTicketListResponseSchema>;
export type ContactInquiryResult = z.infer<typeof contactInquiryResponseSchema>;

export interface CreateSupportTicketInput {
  subject: string;
  category: "billing" | "account" | "invoices" | "inventory" | "payments" | "ai" | "technical";
  priority: "normal" | "urgent";
  email: string;
  reference?: string;
  description: string;
  attachmentName?: string;
}

export interface ContactInquiryInput {
  name: string;
  email: string;
  businessName: string;
  subject: string;
  message: string;
}
export type SubscriptionCheckoutPayload = z.infer<typeof subscriptionCheckoutPayloadSchema>;
export type SubscriptionCheckoutResult = z.infer<typeof subscriptionCheckoutResultSchema>;

export interface ListConversationsQuery {
  q?: string;
  limit?: number;
  cursor?: string;
}

export interface StreamAssistantMessageInput {
  content: string;
  businessDataEnabled?: boolean;
  idempotencyKey?: string;
  signal?: AbortSignal;
  onEvent: (event: AssistantSSEEvent) => void;
}

export interface StreamAssistantMessageResult {
  terminalEvent: "message.completed" | "error" | null;
}

/** Authentication results deliberately never contain browser-readable tokens. */
export interface AuthResponseData {
  tokenType?: string;
  expiresIn?: number;
  verificationRequired?: boolean;
  message?: string;
  user?: BackendUser;
}

export function isEmailUnverifiedUser(
  user: Pick<BackendUser, "status" | "verifiedAt" | "emailVerifiedAt"> | null | undefined
): boolean {
  if (!user) return false;
  if (typeof user.status === "string" && user.status.toLowerCase() === "unverified") {
    return true;
  }
  const hasTimestampField = user.verifiedAt !== undefined || user.emailVerifiedAt !== undefined;
  return hasTimestampField && !user.verifiedAt && !user.emailVerifiedAt;
}

export interface CreateBusinessInput {
  name: string;
  legalName?: string;
  phone?: string;
  address?: string;
  timezone?: string;
  currency?: string;
  invoicePrefix?: string;
}

export interface UpdateBusinessInput {
  name?: string;
  legalName?: string;
  phone?: string;
  address?: string;
  timezone?: string;
  invoicePrefix?: string;
}

export interface CreateCustomerInput {
  name?: string;
  fullName?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface UpdateCustomerInput {
  name?: string;
  fullName?: string;
  phone?: string;
  mobile?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export interface CreateProductInput {
  name: string;
  sku: string;
  barcode?: string;
  category?: string;
  description?: string;
  unit?: string;
  salePriceMinor: number;
  costPriceMinor: number;
  currency?: string;
  taxRateBasisPoints?: number;
  reorderLevel?: number;
  initialStock?: number;
}

export interface UpdateProductInput {
  name?: string;
  barcode?: string;
  category?: string;
  description?: string;
  unit?: string;
  salePriceMinor?: number;
  costPriceMinor?: number;
  taxRateBasisPoints?: number;
  reorderLevel?: number;
}

export interface StockAdjustmentInput {
  productId: string;
  quantity: number;
  movementType: "initial" | "adjustment" | "received" | "sale" | "returned" | "damaged" | "transfer";
  notes?: string;
  idempotencyKey?: string;
}

export interface OrderLineInput {
  productId: string;
  quantity: number;
  discountMinor?: number;
}

export interface CreateOrderInput {
  customerId: string;
  orderNumber?: string;
  orderDate?: string;
  status?: "draft" | "pending";
  discountMinor?: number;
  notes?: string;
  source?: "web" | "api" | "ai_assistant" | "pos";
  items: OrderLineInput[];
}

export interface UpdateOrderInput {
  customerId?: string;
  orderDate?: string;
  status?: "draft" | "pending";
  discountMinor?: number;
  notes?: string | null;
  items?: OrderLineInput[];
}

export interface OrderMutationOptions {
  idempotencyKey?: string;
  version?: number;
}

export interface InvoiceLineInput {
  productId: string;
  quantity: number;
  discountMinor?: number;
}

export interface CreateInvoiceInput {
  customerId: string;
  orderId?: string;
  invoiceDate?: string;
  dueDate?: string;
  reference?: string;
  notes?: string;
  discountMinor?: number;
  taxRateBasisPoints?: number;
  items?: InvoiceLineInput[];
}

export interface UpdateInvoiceInput {
  customerId?: string;
  invoiceDate?: string;
  dueDate?: string;
  reference?: string | null;
  notes?: string | null;
  discountMinor?: number;
  taxRateBasisPoints?: number;
  items?: InvoiceLineInput[];
}

export type InvoiceMutationOptions = OrderMutationOptions;

export interface PaymentAllocationInput {
  invoiceId: string;
  amountMinor: number;
}

export interface CreatePaymentInput {
  customerId: string;
  invoiceId?: string;
  amountMinor: number;
  method: PaymentMethod;
  receivedAt?: string;
  reference?: string;
  notes?: string;
  allocations?: PaymentAllocationInput[];
}

export interface AllocatePaymentInput {
  allocations: PaymentAllocationInput[];
}

export interface CreatePaymentReminderInput {
  invoiceId: string;
  channel: ReminderChannel;
  scheduledFor?: string;
  message?: string;
}

export interface DateRangeAnalyticsQuery {
  from?: string;
  to?: string;
}

export interface SalesAnalyticsQuery extends DateRangeAnalyticsQuery {
  granularity?: AnalyticsGranularity;
}

export interface RankedAnalyticsQuery extends DateRangeAnalyticsQuery {
  limit?: number;
}

export interface ListNotificationsQuery {
  category?: NotificationCategory;
  unreadOnly?: boolean;
  limit?: number;
  cursor?: string;
}

export interface UpdateNotificationPreferencesInput {
  emailEnabled?: boolean;
  smsEnabled?: boolean;
  whatsappEnabled?: boolean;
  paymentRemindersEnabled?: boolean;
  stockAlertsEnabled?: boolean;
  orderUpdatesEnabled?: boolean;
  weeklySummaryEnabled?: boolean;
  notificationEmail?: string | null;
  whatsappPhone?: string | null;
  smsPhone?: string | null;
  whatsappOptedIn?: boolean;
}

export interface ListDeliveriesQuery {
  channel?: DeliveryChannel;
  status?: DeliveryStatus;
  limit?: number;
  cursor?: string;
}

export interface ListOutboxEventsQuery {
  status?: OutboxStatus;
  eventType?: string;
  limit?: number;
  cursor?: string;
}

export type PaymentMutationOptions = OrderMutationOptions;

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function basisPointsToPercent(bps: number): number {
  return bps / 100;
}

export function percentToBasisPoints(percent: number): number {
  return Math.round(percent * 100);
}

export function toFrontendCustomer(backend: BackendCustomer, ledger?: CustomerLedgerSummary): Customer {
  return {
    id: backend.id,
    businessId: backend.businessId,
    fullName: backend.name,
    mobile: backend.phone ?? "",
    email: backend.email ?? undefined,
    address: backend.address
      ? {
          line1: backend.address,
          city: "",
          state: "",
          pinCode: "",
          country: "India",
        }
      : undefined,
    city: "",
    notes: backend.notes ?? undefined,
    openingBalance: 0,
    totalPurchases: paiseToRupees(ledger ? ledger.totalBilledMinor : backend.totalBilledMinor),
    totalPaid: paiseToRupees(ledger ? ledger.totalPaidMinor : backend.totalPaidMinor),
    outstandingBalance: paiseToRupees(ledger ? ledger.outstandingMinor : backend.outstandingMinor),
    status: backend.archivedAt ? "inactive" : "active",
    createdAt: backend.createdAt,
    lastTransactionAt: ledger?.lastTransactionAt ?? backend.lastTransactionAt ?? null,
  };
}

export function toFrontendCustomerLedgerEntry(backend: BackendCustomerLedgerEntry): CustomerLedgerEntry {
  return {
    id: backend.id,
    businessId: backend.businessId,
    customerId: backend.customerId,
    date: backend.date,
    transactionType: backend.transactionType,
    description: backend.description,
    referenceId: backend.referenceId ?? undefined,
    referenceNumber: backend.referenceNumber ?? undefined,
    debit: paiseToRupees(backend.debitMinor),
    credit: paiseToRupees(backend.creditMinor),
    runningBalance: paiseToRupees(backend.runningBalanceMinor),
  };
}

export function toFrontendPayment(backend: BackendPayment): Payment {
  const allocations: PaymentAllocation[] = backend.allocations.map((alloc) => ({
    id: alloc.id,
    paymentId: alloc.paymentId,
    invoiceId: alloc.invoiceId,
    invoiceNumber: alloc.invoiceNumber ?? undefined,
    amount: paiseToRupees(alloc.amountMinor),
    createdAt: alloc.createdAt,
  }));

  const primaryAllocation = allocations[0];
  const invoiceNumberLabel =
    allocations.length === 1
      ? primaryAllocation?.invoiceNumber
      : allocations.length > 1
        ? `${allocations.length} invoices`
        : undefined;

  return {
    id: backend.id,
    businessId: backend.businessId,
    customerId: backend.customerId,
    customerName: backend.customerName ?? undefined,
    paymentNumber: backend.paymentNumber,
    invoiceId: primaryAllocation?.invoiceId,
    invoiceNumber: invoiceNumberLabel,
    amount: paiseToRupees(backend.amountMinor),
    allocatedAmount: paiseToRupees(backend.allocatedMinor),
    unallocatedAmount: paiseToRupees(backend.unallocatedMinor),
    paymentDate: backend.receivedAt,
    method: backend.method as PaymentMethod,
    status: backend.status as PaymentTransactionStatus,
    referenceNumber: backend.reference ?? undefined,
    notes: backend.notes ?? undefined,
    recordedBy: backend.recordedByName ?? "Team member",
    recordedById: backend.recordedBy ?? undefined,
    version: backend.version,
    allocations,
    createdAt: backend.createdAt,
  };
}

export function toFrontendPaymentReminder(backend: BackendPaymentReminder): PaymentReminder {
  return {
    id: backend.id,
    businessId: backend.businessId,
    customerId: backend.customerId,
    customerName: backend.customerName ?? undefined,
    customerMobile: backend.customerMobile ?? undefined,
    customerEmail: backend.customerEmail ?? undefined,
    invoiceId: backend.invoiceId,
    invoiceNumber: backend.invoiceNumber ?? undefined,
    outstandingAmount: paiseToRupees(backend.outstandingMinor),
    dueDate: backend.dueDate,
    channel: backend.channel as ReminderChannel,
    status: backend.status as ReminderStatus,
    lastSentAt: backend.lastSentAt ?? null,
    scheduledFor: backend.scheduledFor ?? null,
    message: backend.message,
    createdAt: backend.createdAt,
    updatedAt: backend.updatedAt,
  };
}

export function toFrontendProduct(backend: BackendProduct): Product {
  const available = Math.max(0, backend.onHand - backend.reserved);
  let stockStatus: StockStatus = "in_stock";
  if (backend.onHand <= 0) {
    stockStatus = "out_of_stock";
  } else if (available <= backend.reorderLevel) {
    stockStatus = "low_stock";
  }

  return {
    id: backend.id,
    businessId: backend.businessId,
    name: backend.name,
    sku: backend.sku,
    barcode: backend.barcode ?? undefined,
    category: backend.category || "General",
    description: backend.description ?? "",
    purchasePrice: paiseToRupees(backend.costPriceMinor),
    sellingPrice: paiseToRupees(backend.salePriceMinor),
    currentStock: backend.onHand,
    onHand: backend.onHand,
    reserved: backend.reserved,
    availableStock: available,
    lowStockThreshold: backend.reorderLevel,
    stockStatus,
    unit: (backend.unit as UnitType) || "piece",
    createdAt: backend.createdAt,
    updatedAt: backend.updatedAt,
  };
}

export function toFrontendOrder(backend: BackendOrder): Order {
  return {
    id: backend.id,
    businessId: backend.businessId,
    orderNumber: backend.orderNumber,
    customerId: backend.customerId,
    customerName: backend.customerName ?? undefined,
    invoiceId: backend.invoiceId ?? undefined,
    items: backend.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: paiseToRupees(item.unitPriceMinor),
      discount: paiseToRupees(item.discountMinor),
      lineTotal: paiseToRupees(item.lineTotalMinor),
    })),
    subtotal: paiseToRupees(backend.subtotalMinor),
    discount: paiseToRupees(backend.discountMinor),
    total: paiseToRupees(backend.totalMinor),
    currency: (backend.currency as CurrencyCode) || "INR",
    notes: backend.notes ?? undefined,
    paymentStatus: backend.paymentStatus as PaymentStatus,
    status: backend.status as OrderStatus,
    orderDate: backend.orderDate,
    confirmedAt: backend.confirmedAt ?? null,
    completedAt: backend.completedAt ?? null,
    cancelledAt: backend.cancelledAt ?? null,
    version: backend.version,
    createdAt: backend.createdAt,
    updatedAt: backend.updatedAt,
  };
}

export function toFrontendInvoice(backend: BackendInvoice): Invoice {
  return {
    id: backend.id,
    businessId: backend.businessId,
    invoiceNumber: backend.invoiceNumber,
    customerId: backend.customerId,
    customerName: backend.customerName ?? undefined,
    orderId: backend.orderId ?? undefined,
    billingAddress: backend.billingAddress
      ? {
          line1: backend.billingAddress,
          city: "",
          state: "",
          pinCode: "",
          country: "India",
        }
      : undefined,
    invoiceDate: backend.invoiceDate,
    dueDate: backend.dueDate,
    issuedAt: backend.issuedAt ?? null,
    voidedAt: backend.voidedAt ?? null,
    reference: backend.reference ?? undefined,
    notes: backend.notes ?? undefined,
    items: backend.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      sku: item.sku,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: paiseToRupees(item.unitPriceMinor),
      discount: paiseToRupees(item.discountMinor),
      taxRate: basisPointsToPercent(item.taxRateBasisPoints),
      taxAmount: paiseToRupees(item.taxAmountMinor),
      lineTotal: paiseToRupees(item.lineTotalMinor),
    })),
    subtotal: paiseToRupees(backend.subtotalMinor),
    discount: paiseToRupees(backend.discountMinor),
    taxRate: basisPointsToPercent(backend.taxRateBasisPoints),
    taxAmount: paiseToRupees(backend.taxAmountMinor),
    total: paiseToRupees(backend.totalMinor),
    amountPaid: paiseToRupees(backend.amountPaidMinor),
    balanceDue: paiseToRupees(backend.balanceDueMinor),
    currency: (backend.currency as CurrencyCode) || "INR",
    status: backend.status as InvoiceStatus,
    deliveryStatus: backend.deliveryStatus as InvoiceDeliveryStatus,
    version: backend.version,
    createdAt: backend.createdAt,
    updatedAt: backend.updatedAt,
  };
}

export function toFrontendBusiness(backend: BusinessData, ownerId = ""): Business {
  return {
    id: backend.id,
    ownerId,
    name: backend.legalName || backend.name,
    type: "other_retail",
    email: "",
    mobile: backend.phone ?? "",
    address: {
      line1: backend.address ?? "",
      city: "",
      state: "",
      pinCode: "",
      country: "India",
    },
    preferences: {
      defaultCurrency: (backend.currency as CurrencyCode) || "INR",
      invoicePrefix: backend.invoicePrefix || "INV-",
      financialYear: "2026-27",
      lowStockThreshold: 5,
      paymentRemindersEnabled: false,
      stockAlertsEnabled: true,
      defaultPaymentTermsDays: 7,
    },
    createdAt: backend.createdAt,
    updatedAt: backend.updatedAt,
  };
}

export function toFrontendNotification(backend: BackendNotification): Notification {
  return {
    id: backend.id,
    businessId: backend.businessId,
    type: backend.type as NotificationType,
    category: backend.category as NotificationCategory,
    title: backend.title,
    description: backend.description,
    href: backend.href ?? undefined,
    entityType: backend.entityType ?? undefined,
    entityId: backend.entityId ?? undefined,
    isRead: backend.isRead,
    readAt: backend.readAt ?? null,
    createdAt: backend.createdAt,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function responseData(value: unknown): unknown {
  return isRecord(value) && "data" in value ? value.data : value;
}

function normaliseErrorPayload(value: unknown, status: number): ApiErrorPayload {
  const candidate = isRecord(value) && isRecord(value.error) ? value.error : value;
  const fieldErrors =
    isRecord(candidate) && isRecord(candidate.fieldErrors)
      ? Object.fromEntries(
          Object.entries(candidate.fieldErrors).filter(
            (entry): entry is [string, string] => typeof entry[1] === "string"
          )
        )
      : undefined;

  const detailEntries =
    isRecord(candidate) && isRecord(candidate.details)
      ? Object.entries(candidate.details).filter(
          (entry): entry is [string, ApiErrorDetailValue] => {
            const val = entry[1];
            return (
              val === null ||
              typeof val === "string" ||
              typeof val === "boolean" ||
              (typeof val === "number" && Number.isFinite(val))
            );
          }
        )
      : [];
  const details = detailEntries.length > 0 ? Object.fromEntries(detailEntries) : undefined;

  return {
    code:
      isRecord(candidate) && typeof candidate.code === "string"
        ? candidate.code
        : status === 0
          ? "network_error"
          : "request_failed",
    message:
      isRecord(candidate) && typeof candidate.message === "string"
        ? candidate.message
        : status === 0
          ? "We could not reach the service. Check your connection and try again."
          : "We could not complete that request. Please try again.",
    fieldErrors,
    details,
    requestId:
      isRecord(candidate) && typeof candidate.requestId === "string"
        ? candidate.requestId
        : undefined,
  };
}

function requestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readJson(text: string): unknown {
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

async function request<T>(
  path: string,
  options: RequestInit,
  schema: z.ZodType<T>
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), CLIENT_REQUEST_TIMEOUT_MS);
  const headers = new Headers(options.headers);

  headers.set("Accept", "application/json");
  headers.set("X-Request-ID", requestId());

  if (!headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const activeBusinessId = getStoredActiveBusinessId();
  if (activeBusinessId && !headers.has("X-Business-ID")) {
    headers.set("X-Business-ID", activeBusinessId);
  }

  try {
    const response = await fetch(`${API_PROXY_PREFIX}${path}`, {
      ...options,
      headers,
      credentials: "same-origin",
      signal: controller.signal,
    });
    const json = readJson(await response.text());

    if (!response.ok) {
      throw new ApiError(response.status, normaliseErrorPayload(json, response.status));
    }

    const parsed = schema.safeParse(responseData(json));
    if (!parsed.success) {
      throw new ApiError(response.status, {
        code: "invalid_response",
        message: "The service returned an unexpected response. Please try again.",
        requestId: response.headers.get("X-Request-ID") ?? undefined,
      });
    }

    return parsed.data;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    throw new ApiError(0, normaliseErrorPayload(null, 0));
  } finally {
    window.clearTimeout(timeout);
  }
}

/** The selected tenant is UI context only; the backend must verify membership. */
export function getStoredActiveBusinessId(): string | null {
  if (typeof window === "undefined") return null;
  return window.sessionStorage.getItem(ACTIVE_BUSINESS_KEY);
}

export function setStoredActiveBusinessId(businessId: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(ACTIVE_BUSINESS_KEY, businessId);
}

export function clearStoredActiveBusinessId() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(ACTIVE_BUSINESS_KEY);
}

function parseAssistantSseFrame(frame: string): AssistantSSEEvent | null {
  const lines = frame.split("\n");
  let id: string | undefined;
  let eventType = "";
  const dataLines: string[] = [];

  for (const line of lines) {
    if (!line || line.startsWith(":")) continue;
    const colonIndex = line.indexOf(":");
    const field = colonIndex === -1 ? line : line.slice(0, colonIndex);
    const value =
      colonIndex === -1 ? "" : line.slice(colonIndex + 1).replace(/^ /, "");

    if (field === "id") {
      id = value;
    } else if (field === "event") {
      eventType = value.trim();
    } else if (field === "data") {
      dataLines.push(value);
    }
  }

  if (dataLines.length === 0) return null;
  const payload = readJson(dataLines.join("\n"));
  if (payload === null) {
    throw new ApiError(502, {
      code: "invalid_response",
      message: "The assistant stream returned malformed event data.",
    });
  }

  const schemaMap = {
    "message.started": assistantSseMessageStartedSchema,
    "text.delta": assistantSseTextDeltaSchema,
    "tool.started": assistantSseToolStartedSchema,
    "tool.preview": assistantSseToolPreviewSchema,
    "confirmation.required": assistantSseConfirmationRequiredSchema,
    "tool.completed": assistantSseToolCompletedSchema,
    "message.completed": assistantSseMessageCompletedSchema,
    error: assistantSseErrorSchema,
  } as const;

  if (!(eventType in schemaMap)) {
    return null;
  }

  const key = eventType as keyof typeof schemaMap;
  const parsed = schemaMap[key].safeParse(payload);
  if (!parsed.success) {
    throw new ApiError(502, {
      code: "invalid_response",
      message: "The assistant stream returned an unexpected event payload.",
    });
  }

  return { id, type: key, data: parsed.data } as AssistantSSEEvent;
}

async function streamAssistantTurn(
  businessId: string,
  conversationId: string,
  input: StreamAssistantMessageInput
): Promise<StreamAssistantMessageResult> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), CLIENT_STREAM_TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  input.signal?.addEventListener("abort", onCallerAbort, { once: true });
  if (input.signal?.aborted) {
    controller.abort();
  }

  const headers = new Headers();
  headers.set("Accept", "text/event-stream");
  headers.set("Content-Type", "application/json");
  headers.set("X-Request-ID", requestId());
  headers.set("X-Business-ID", businessId);
  if (input.idempotencyKey) {
    headers.set("Idempotency-Key", input.idempotencyKey);
  }

  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  let terminalEvent: "message.completed" | "error" | null = null;

  try {
    const response = await fetch(
      `${API_PROXY_PREFIX}/api/v1/businesses/${encodeURIComponent(businessId)}/conversations/${encodeURIComponent(conversationId)}/messages`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          content: input.content,
          ...(input.businessDataEnabled !== undefined
            ? { businessDataEnabled: input.businessDataEnabled }
            : {}),
        }),
        credentials: "same-origin",
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      const json = readJson(await response.text());
      throw new ApiError(response.status, normaliseErrorPayload(json, response.status));
    }

    if (!response.body) {
      throw new ApiError(502, {
        code: "empty_stream",
        message: "The assistant returned an empty response stream.",
        requestId: response.headers.get("X-Request-ID") ?? undefined,
      });
    }

    reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, "\n").replace(/\r(?!$)/g, "\n");

      let separatorIndex = buffer.indexOf("\n\n");
      while (separatorIndex !== -1) {
        const frame = buffer.slice(0, separatorIndex);
        buffer = buffer.slice(separatorIndex + 2);
        const event = parseAssistantSseFrame(frame);
        if (event) {
          if (event.type === "message.completed" || event.type === "error") {
            terminalEvent = event.type;
          }
          input.onEvent(event);
        }
        separatorIndex = buffer.indexOf("\n\n");
      }
    }

    const trailing = buffer.replace(/\r/g, "\n").trim();
    if (trailing) {
      const event = parseAssistantSseFrame(trailing);
      if (event) {
        if (event.type === "message.completed" || event.type === "error") {
          terminalEvent = event.type;
        }
        input.onEvent(event);
      }
    }

    return { terminalEvent };
  } catch (error) {
    if (input.signal?.aborted) {
      throw new ApiError(0, {
        code: "stream_aborted",
        message: "Assistant response cancelled.",
      });
    }
    if (error instanceof ApiError) throw error;

    throw new ApiError(0, normaliseErrorPayload(null, 0));
  } finally {
    window.clearTimeout(timeout);
    input.signal?.removeEventListener("abort", onCallerAbort);
    reader?.releaseLock();
  }
}

function buildOrderMutationHeaders(options?: OrderMutationOptions): HeadersInit | undefined {
  if (!options?.idempotencyKey && options?.version === undefined) {
    return undefined;
  }
  const headers: Record<string, string> = {};
  if (options.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }
  if (options.version !== undefined) {
    headers["If-Match"] = String(options.version);
  }
  return headers;
}

export const apiClient = {
  auth: {
    register: (data: {
      email: string;
      password: string;
      fullName: string;
      mobile?: string;
      businessName?: string;
    }): Promise<AuthResponseData> =>
      request("/api/v1/auth/register", {
        method: "POST",
        body: JSON.stringify(data),
      }, z.object({
        tokenType: z.string().optional(),
        expiresIn: z.number().optional(),
        verificationRequired: z.boolean().optional(),
        message: z.string().optional(),
        user: backendUserSchema.optional(),
      })),

    login: (data: { email: string; password: string }): Promise<AuthResponseData> =>
      request("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify(data),
      }, z.object({
        tokenType: z.string().optional(),
        expiresIn: z.number().optional(),
        user: backendUserSchema.optional(),
      })),

    logout: (): Promise<void> =>
      request("/api/v1/auth/logout", { method: "POST" }, emptyResponseSchema).then(() => undefined),

    getMe: (): Promise<MeResponseData> => request("/api/v1/me", {}, meResponseSchema),

    verifyEmail: (token: string): Promise<{ message?: string }> =>
      request("/api/v1/auth/verify-email", {
        method: "POST",
        body: JSON.stringify({ token }),
      }, messageSchema),

    resendVerification: (email?: string): Promise<{ message?: string }> => {
      const normalizedEmail = email?.trim();
      return request(
        "/api/v1/auth/resend-verification",
        normalizedEmail
          ? {
              method: "POST",
              body: JSON.stringify({ email: normalizedEmail }),
            }
          : {
              method: "POST",
            },
        messageSchema
      );
    },

    forgotPassword: (email: string): Promise<{ message?: string }> =>
      request("/api/v1/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      }, messageSchema),

    resetPassword: (data: { token: string; newPassword: string }): Promise<{ message?: string }> =>
      request("/api/v1/auth/reset-password", {
        method: "POST",
        body: JSON.stringify(data),
      }, messageSchema),

    updateProfile: (data: { fullName: string; mobile?: string | null }): Promise<BackendUser> =>
      request(
        "/api/v1/me",
        {
          method: "PATCH",
          body: JSON.stringify(data),
        },
        backendUserSchema
      ),

    changePassword: (data: {
      currentPassword: string;
      newPassword: string;
    }): Promise<{ message?: string }> =>
      request(
        "/api/v1/auth/change-password",
        {
          method: "POST",
          body: JSON.stringify(data),
        },
        messageSchema
      ),

    listSessions: (): Promise<SessionListResponse> =>
      request("/api/v1/me/sessions", {}, sessionListResponseSchema),

    revokeSession: (sessionId: string): Promise<{ message?: string }> =>
      request(
        `/api/v1/me/sessions/${encodeURIComponent(sessionId)}`,
        { method: "DELETE" },
        messageSchema
      ),

    revokeOtherSessions: (): Promise<RevokeOtherSessionsResponse> =>
      request(
        "/api/v1/me/sessions/revoke-others",
        { method: "POST", body: JSON.stringify({}) },
        revokeOtherSessionsResponseSchema
      ),

    listInvitations: (): Promise<PendingInvitationListResponse> =>
      request("/api/v1/me/invitations", {}, pendingInvitationListResponseSchema),

    acceptInvitation: (
      invitationId: string,
      options?: { idempotencyKey?: string }
    ): Promise<MemberDetail> =>
      request(
        `/api/v1/me/invitations/${encodeURIComponent(invitationId)}/accept`,
        {
          method: "POST",
          ...(options?.idempotencyKey
            ? { headers: { "Idempotency-Key": options.idempotencyKey } }
            : {}),
          body: JSON.stringify({}),
        },
        memberSchema
      ),
  },

  businesses: {
    list: (): Promise<UserBusinessMembership[]> =>
      request("/api/v1/businesses", {}, z.array(membershipSchema)),
    get: (businessId: string): Promise<BusinessData> =>
      request(`/api/v1/businesses/${encodeURIComponent(businessId)}`, {}, businessSchema),
    create: (data: CreateBusinessInput): Promise<BusinessData> =>
      request("/api/v1/businesses", {
        method: "POST",
        body: JSON.stringify(data),
      }, businessSchema),
    update: (businessId: string, data: UpdateBusinessInput): Promise<BusinessData> =>
      request(`/api/v1/businesses/${encodeURIComponent(businessId)}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      }, businessSchema),
    listMembers: (businessId: string): Promise<MemberDetail[]> =>
      request(`/api/v1/businesses/${encodeURIComponent(businessId)}/members`, {}, z.array(memberSchema)),
    inviteMember: (
      businessId: string,
      data: { email: string; role: "owner" | "staff" | "admin" }
    ): Promise<MemberDetail> =>
      request(`/api/v1/businesses/${encodeURIComponent(businessId)}/invitations`, {
        method: "POST",
        body: JSON.stringify(data),
      }, memberSchema),
    updateMember: (
      businessId: string,
      memberId: string,
      data: { role?: "owner" | "staff" | "admin"; status?: "active" | "invited" | "suspended" }
    ): Promise<MemberDetail> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/members/${encodeURIComponent(memberId)}`,
        { method: "PATCH", body: JSON.stringify(data) },
        memberSchema
      ),
    removeMember: (businessId: string, memberId: string): Promise<{ message?: string }> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/members/${encodeURIComponent(memberId)}`,
        { method: "DELETE" },
        messageSchema
      ),
  },

  customers: {
    list: (
      businessId: string,
      query?: { q?: string; limit?: number; cursor?: string }
    ): Promise<CustomerListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers${qs ? `?${qs}` : ""}`,
        {},
        customerListResponseSchema
      );
    },
    get: (businessId: string, customerId: string): Promise<BackendCustomer> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers/${encodeURIComponent(customerId)}`,
        {},
        backendCustomerSchema
      ),
    create: (businessId: string, data: CreateCustomerInput): Promise<BackendCustomer> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers`,
        {
          method: "POST",
          body: JSON.stringify({
            name: data.fullName || data.name,
            phone: data.mobile || data.phone,
            email: data.email || undefined,
            address: data.address || undefined,
            notes: data.notes || undefined,
          }),
        },
        backendCustomerSchema
      ),
    update: (businessId: string, customerId: string, data: UpdateCustomerInput): Promise<BackendCustomer> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers/${encodeURIComponent(customerId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            name: data.fullName || data.name,
            phone: data.mobile || data.phone,
            email: data.email,
            address: data.address,
            notes: data.notes,
          }),
        },
        backendCustomerSchema
      ),
    archive: (businessId: string, customerId: string): Promise<{ message?: string }> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers/${encodeURIComponent(customerId)}`,
        { method: "DELETE" },
        messageSchema
      ),
    getLedger: (
      businessId: string,
      customerId: string,
      query?: { limit?: number }
    ): Promise<CustomerLedgerSummary> => {
      const search = new URLSearchParams();
      if (query?.limit) search.set("limit", String(query.limit));
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/customers/${encodeURIComponent(customerId)}/ledger${qs ? `?${qs}` : ""}`,
        {},
        customerLedgerSummarySchema
      );
    },
  },

  products: {
    list: (
      businessId: string,
      query?: { q?: string; limit?: number; cursor?: string }
    ): Promise<ProductListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products${qs ? `?${qs}` : ""}`,
        {},
        productListResponseSchema
      );
    },
    get: (businessId: string, productId: string): Promise<BackendProduct> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}`,
        {},
        backendProductSchema
      ),
    create: (businessId: string, data: CreateProductInput): Promise<BackendProduct> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products`,
        {
          method: "POST",
          body: JSON.stringify(data),
        },
        backendProductSchema
      ),
    update: (businessId: string, productId: string, data: UpdateProductInput): Promise<BackendProduct> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}`,
        {
          method: "PATCH",
          body: JSON.stringify(data),
        },
        backendProductSchema
      ),
    archive: (businessId: string, productId: string): Promise<{ message?: string }> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}`,
        { method: "DELETE" },
        messageSchema
      ),
    getMovements: (
      businessId: string,
      productId: string,
      query?: { limit?: number; cursor?: string }
    ): Promise<{ movements: BackendStockMovement[]; nextCursor?: string | null }> => {
      const search = new URLSearchParams();
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/products/${encodeURIComponent(productId)}/movements${qs ? `?${qs}` : ""}`,
        {},
        stockMovementsListResponseSchema
      );
    },
  },

  inventory: {
    list: (
      businessId: string,
      query?: { q?: string; lowStockOnly?: boolean; limit?: number; cursor?: string }
    ): Promise<InventoryListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.lowStockOnly) search.set("lowStockOnly", "true");
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/inventory${qs ? `?${qs}` : ""}`,
        {},
        inventoryListResponseSchema
      );
    },
    adjust: (businessId: string, data: StockAdjustmentInput): Promise<BackendStockMovement> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/inventory/adjustments`,
        {
          method: "POST",
          body: JSON.stringify(data),
        },
        stockMovementSchema
      ),
  },

  orders: {
    list: (
      businessId: string,
      query?: {
        q?: string;
        status?: OrderStatus;
        customerId?: string;
        from?: string;
        to?: string;
        limit?: number;
        cursor?: string;
      }
    ): Promise<OrderListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.status) search.set("status", query.status);
      if (query?.customerId) search.set("customerId", query.customerId);
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders${qs ? `?${qs}` : ""}`,
        {},
        orderListResponseSchema
      );
    },
    get: (businessId: string, orderId: string): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}`,
        {},
        backendOrderSchema
      ),
    create: (
      businessId: string,
      data: CreateOrderInput,
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendOrderSchema
      ),
    update: (
      businessId: string,
      orderId: string,
      data: UpdateOrderInput,
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}`,
        {
          method: "PATCH",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendOrderSchema
      ),
    confirm: (
      businessId: string,
      orderId: string,
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}/confirm`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
        },
        backendOrderSchema
      ),
    process: (
      businessId: string,
      orderId: string,
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}/process`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
        },
        backendOrderSchema
      ),
    complete: (
      businessId: string,
      orderId: string,
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}/complete`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
        },
        backendOrderSchema
      ),
    cancel: (
      businessId: string,
      orderId: string,
      data?: { reason?: string },
      options?: OrderMutationOptions
    ): Promise<BackendOrder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/orders/${encodeURIComponent(orderId)}/cancel`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: data ? JSON.stringify(data) : undefined,
        },
        backendOrderSchema
      ),
  },

  invoices: {
    list: (
      businessId: string,
      query?: {
        q?: string;
        status?: InvoiceStatus;
        customerId?: string;
        orderId?: string;
        from?: string;
        to?: string;
        limit?: number;
        cursor?: string;
      }
    ): Promise<InvoiceListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.status) search.set("status", query.status);
      if (query?.customerId) search.set("customerId", query.customerId);
      if (query?.orderId) search.set("orderId", query.orderId);
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices${qs ? `?${qs}` : ""}`,
        {},
        invoiceListResponseSchema
      );
    },
    get: (businessId: string, invoiceId: string): Promise<BackendInvoice> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}`,
        {},
        backendInvoiceSchema
      ),
    create: (
      businessId: string,
      data: CreateInvoiceInput,
      options?: InvoiceMutationOptions
    ): Promise<BackendInvoice> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendInvoiceSchema
      ),
    update: (
      businessId: string,
      invoiceId: string,
      data: UpdateInvoiceInput,
      options?: InvoiceMutationOptions
    ): Promise<BackendInvoice> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}`,
        {
          method: "PATCH",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendInvoiceSchema
      ),
    issue: (
      businessId: string,
      invoiceId: string,
      options?: InvoiceMutationOptions
    ): Promise<BackendInvoice> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}/issue`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
        },
        backendInvoiceSchema
      ),
    void: (
      businessId: string,
      invoiceId: string,
      data?: { reason?: string },
      options?: InvoiceMutationOptions
    ): Promise<BackendInvoice> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}/void`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: data ? JSON.stringify(data) : undefined,
        },
        backendInvoiceSchema
      ),
    share: (
      businessId: string,
      invoiceId: string,
      channel: InvoiceShareChannel = "link"
    ): Promise<InvoiceShareResult> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}/share`,
        {
          method: "POST",
          body: JSON.stringify({ channel }),
        },
        invoiceShareResultSchema
      ),
    downloadPdf: async (
      businessId: string,
      invoiceId: string,
      fallbackFilename?: string
    ): Promise<{ blob: Blob; filename: string }> => {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), CLIENT_REQUEST_TIMEOUT_MS);
      const headers = new Headers();
      headers.set("Accept", "application/pdf");
      headers.set("X-Request-ID", requestId());
      const activeBusinessId = getStoredActiveBusinessId() || businessId;
      if (activeBusinessId) {
        headers.set("X-Business-ID", activeBusinessId);
      }

      try {
        const response = await fetch(
          `${API_PROXY_PREFIX}/api/v1/businesses/${encodeURIComponent(businessId)}/invoices/${encodeURIComponent(invoiceId)}/pdf`,
          {
            method: "GET",
            headers,
            credentials: "same-origin",
            signal: controller.signal,
          }
        );

        if (!response.ok) {
          const errorJson = readJson(await response.text());
          throw new ApiError(response.status, normaliseErrorPayload(errorJson, response.status));
        }

        const disposition = response.headers.get("Content-Disposition") ?? "";
        const match = /filename="?([^";\r\n]+)"?/i.exec(disposition);
        const filename = match?.[1]?.trim() || fallbackFilename || `invoice-${invoiceId}.pdf`;
        return {
          blob: await response.blob(),
          filename,
        };
      } catch (error) {
        if (error instanceof ApiError) throw error;
        throw new ApiError(0, normaliseErrorPayload(null, 0));
      } finally {
        window.clearTimeout(timeout);
      }
    },
  },

  payments: {
    list: (
      businessId: string,
      query?: {
        q?: string;
        customerId?: string;
        invoiceId?: string;
        method?: PaymentMethod;
        status?: PaymentTransactionStatus;
        unallocatedOnly?: boolean;
        from?: string;
        to?: string;
        limit?: number;
        cursor?: string;
      }
    ): Promise<PaymentListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.customerId) search.set("customerId", query.customerId);
      if (query?.invoiceId) search.set("invoiceId", query.invoiceId);
      if (query?.method) search.set("method", query.method);
      if (query?.status) search.set("status", query.status);
      if (query?.unallocatedOnly) search.set("unallocatedOnly", "true");
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payments${qs ? `?${qs}` : ""}`,
        {},
        paymentListResponseSchema
      );
    },
    get: (businessId: string, paymentId: string): Promise<BackendPayment> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payments/${encodeURIComponent(paymentId)}`,
        {},
        backendPaymentSchema
      ),
    create: (
      businessId: string,
      data: CreatePaymentInput,
      options?: PaymentMutationOptions
    ): Promise<BackendPayment> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payments`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendPaymentSchema
      ),
    allocate: (
      businessId: string,
      paymentId: string,
      data: AllocatePaymentInput,
      options?: PaymentMutationOptions
    ): Promise<BackendPayment> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payments/${encodeURIComponent(paymentId)}/allocations`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendPaymentSchema
      ),
  },

  paymentReminders: {
    list: (
      businessId: string,
      query?: {
        status?: ReminderStatus;
        channel?: ReminderChannel;
        customerId?: string;
        invoiceId?: string;
        limit?: number;
        cursor?: string;
      }
    ): Promise<PaymentReminderListResponse> => {
      const search = new URLSearchParams();
      if (query?.status) search.set("status", query.status);
      if (query?.channel) search.set("channel", query.channel);
      if (query?.customerId) search.set("customerId", query.customerId);
      if (query?.invoiceId) search.set("invoiceId", query.invoiceId);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payment-reminders${qs ? `?${qs}` : ""}`,
        {},
        paymentReminderListResponseSchema
      );
    },
    create: (
      businessId: string,
      data: CreatePaymentReminderInput,
      options?: PaymentMutationOptions
    ): Promise<BackendPaymentReminder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payment-reminders`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
          body: JSON.stringify(data),
        },
        backendPaymentReminderSchema
      ),
    cancel: (
      businessId: string,
      reminderId: string,
      options?: PaymentMutationOptions
    ): Promise<BackendPaymentReminder> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/payment-reminders/${encodeURIComponent(reminderId)}/cancel`,
        {
          method: "POST",
          headers: buildOrderMutationHeaders(options),
        },
        backendPaymentReminderSchema
      ),
  },
  dashboard: {
    summary: (
      businessId: string,
      query?: DateRangeAnalyticsQuery
    ): Promise<DashboardSummaryData> => {
      const search = new URLSearchParams();
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/dashboard/summary${qs ? `?${qs}` : ""}`,
        {},
        dashboardSummarySchema
      );
    },
    sales: (
      businessId: string,
      query?: SalesAnalyticsQuery
    ): Promise<SalesAnalyticsData> => {
      const search = new URLSearchParams();
      if (query?.granularity) search.set("granularity", query.granularity);
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/dashboard/sales${qs ? `?${qs}` : ""}`,
        {},
        salesAnalyticsSchema
      );
    },
    inventory: (
      businessId: string,
      query?: RankedAnalyticsQuery
    ): Promise<InventoryAnalyticsData> => {
      const search = new URLSearchParams();
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      if (query?.limit) search.set("limit", String(query.limit));
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/dashboard/inventory${qs ? `?${qs}` : ""}`,
        {},
        inventoryAnalyticsSchema
      );
    },
    customers: (
      businessId: string,
      query?: RankedAnalyticsQuery
    ): Promise<CustomerAnalyticsData> => {
      const search = new URLSearchParams();
      if (query?.from) search.set("from", query.from);
      if (query?.to) search.set("to", query.to);
      if (query?.limit) search.set("limit", String(query.limit));
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/dashboard/customers${qs ? `?${qs}` : ""}`,
        {},
        customerAnalyticsSchema
      );
    },
  },
  notifications: {
    list: (
      businessId: string,
      query?: ListNotificationsQuery
    ): Promise<NotificationListResponse> => {
      const search = new URLSearchParams();
      if (query?.category) search.set("category", query.category);
      if (typeof query?.unreadOnly === "boolean") {
        search.set("unreadOnly", String(query.unreadOnly));
      }
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notifications${qs ? `?${qs}` : ""}`,
        {},
        notificationListResponseSchema
      );
    },
    updateReadState: (
      businessId: string,
      notificationId: string,
      isRead: boolean
    ): Promise<BackendNotification> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notifications/${encodeURIComponent(notificationId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ isRead }),
        },
        backendNotificationSchema
      ),
    markAllRead: (
      businessId: string,
      category?: NotificationCategory
    ): Promise<MarkAllNotificationsReadResponse> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notifications/read-all`,
        {
          method: "POST",
          body: JSON.stringify(category ? { category } : {}),
        },
        markAllNotificationsReadResponseSchema
      ),
    dismiss: (
      businessId: string,
      notificationId: string
    ): Promise<DismissNotificationResponse> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notifications/${encodeURIComponent(notificationId)}`,
        {
          method: "DELETE",
        },
        dismissNotificationResponseSchema
      ),
  },
  notificationPreferences: {
    get: (businessId: string): Promise<NotificationPreferencesData> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notification-preferences`,
        {},
        notificationPreferencesSchema
      ),
    update: (
      businessId: string,
      data: UpdateNotificationPreferencesInput
    ): Promise<NotificationPreferencesData> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notification-preferences`,
        {
          method: "PATCH",
          body: JSON.stringify(data),
        },
        notificationPreferencesSchema
      ),
  },
  notificationDeliveries: {
    list: (
      businessId: string,
      query?: ListDeliveriesQuery
    ): Promise<NotificationDeliveryListResponse> => {
      const search = new URLSearchParams();
      if (query?.channel) search.set("channel", query.channel);
      if (query?.status) search.set("status", query.status);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/notification-deliveries${qs ? `?${qs}` : ""}`,
        {},
        notificationDeliveryListResponseSchema
      );
    },
  },
  outbox: {
    list: (
      businessId: string,
      query?: ListOutboxEventsQuery
    ): Promise<OutboxEventListResponse> => {
      const search = new URLSearchParams();
      if (query?.status) search.set("status", query.status);
      if (query?.eventType) search.set("eventType", query.eventType);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/outbox-events${qs ? `?${qs}` : ""}`,
        {},
        outboxEventListResponseSchema
      );
    },
    replay: (
      businessId: string,
      eventId: string
    ): Promise<OutboxEventData> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/outbox-events/${encodeURIComponent(eventId)}/replay`,
        {
          method: "POST",
        },
        outboxEventSummarySchema
      ),
  },
  assistant: {
    listConversations: (
      businessId: string,
      query?: ListConversationsQuery
    ): Promise<ConversationListResponse> => {
      const search = new URLSearchParams();
      if (query?.q) search.set("q", query.q);
      if (query?.limit) search.set("limit", String(query.limit));
      if (query?.cursor) search.set("cursor", query.cursor);
      const qs = search.toString();
      return request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/conversations${qs ? `?${qs}` : ""}`,
        { headers: { "X-Business-ID": businessId } },
        conversationListResponseSchema
      );
    },
    createConversation: (
      businessId: string,
      input?: { title?: string }
    ): Promise<BackendAIConversation> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/conversations`,
        {
          method: "POST",
          headers: { "X-Business-ID": businessId },
          body: JSON.stringify(input ?? {}),
        },
        aiConversationSchema
      ),
    getConversation: (
      businessId: string,
      conversationId: string
    ): Promise<BackendAIConversation> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/conversations/${encodeURIComponent(conversationId)}`,
        { headers: { "X-Business-ID": businessId } },
        aiConversationSchema
      ),
    archiveConversation: (
      businessId: string,
      conversationId: string
    ): Promise<ArchiveConversationResponse> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/conversations/${encodeURIComponent(conversationId)}`,
        {
          method: "DELETE",
          headers: { "X-Business-ID": businessId },
        },
        archiveConversationResponseSchema
      ),
    streamMessage: (
      businessId: string,
      conversationId: string,
      input: StreamAssistantMessageInput
    ): Promise<StreamAssistantMessageResult> =>
      streamAssistantTurn(businessId, conversationId, input),
    updateMessageFeedback: (
      businessId: string,
      conversationId: string,
      messageId: string,
      feedback: "up" | "down" | null
    ): Promise<BackendAIMessage> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/feedback`,
        {
          method: "PATCH",
          headers: { "X-Business-ID": businessId },
          body: JSON.stringify({ feedback }),
        },
        backendAIMessageSchema
      ),
    getUsage: (businessId: string): Promise<AssistantUsage> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/assistant/usage`,
        { headers: { "X-Business-ID": businessId } },
        assistantUsageSchema
      ),
    confirmAction: (
      businessId: string,
      actionId: string,
      options?: { idempotencyKey?: string }
    ): Promise<AssistantActionExecutionResult> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/assistant/actions/${encodeURIComponent(actionId)}/confirm`,
        {
          method: "POST",
          headers: {
            "X-Business-ID": businessId,
            ...(options?.idempotencyKey
              ? { "Idempotency-Key": options.idempotencyKey }
              : {}),
          },
          body: JSON.stringify({}),
        },
        assistantActionExecutionResultSchema
      ),
    cancelAction: (
      businessId: string,
      actionId: string
    ): Promise<AssistantActionExecutionResult> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/assistant/actions/${encodeURIComponent(actionId)}/cancel`,
        {
          method: "POST",
          headers: { "X-Business-ID": businessId },
          body: JSON.stringify({}),
        },
        assistantActionExecutionResultSchema
      ),
  },

  plans: {
    list: (): Promise<PlanListResponse> => request("/api/v1/plans", {}, planListResponseSchema),
  },

  subscriptions: {
    get: (businessId: string): Promise<SubscriptionSummary> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/subscription`,
        { headers: { "X-Business-ID": businessId } },
        subscriptionSummarySchema
      ),
    checkout: (
      businessId: string,
      input: { planKey: "pro" | "premium"; totalCount?: number },
      options?: { idempotencyKey?: string }
    ): Promise<SubscriptionCheckoutResult> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/subscription/checkout`,
        {
          method: "POST",
          headers: {
            "X-Business-ID": businessId,
            ...(options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
          },
          body: JSON.stringify(input),
        },
        subscriptionCheckoutResultSchema
      ),
    cancel: (
      businessId: string,
      input: { cancelAtPeriodEnd?: boolean; reason?: string },
      options?: { version?: number; idempotencyKey?: string }
    ): Promise<SubscriptionSummary> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/subscription/cancel`,
        {
          method: "POST",
          headers: {
            "X-Business-ID": businessId,
            ...(options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
            ...(options?.version !== undefined ? { "If-Match": `"${options.version}"` } : {}),
          },
          body: JSON.stringify(input),
        },
        subscriptionSummarySchema
      ),
  },

  supportTickets: {
    list: (businessId: string): Promise<SupportTicketListResponse> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/support-tickets`,
        { headers: { "X-Business-ID": businessId } },
        supportTicketListResponseSchema
      ),
    create: (businessId: string, data: CreateSupportTicketInput): Promise<SupportTicket> =>
      request(
        `/api/v1/businesses/${encodeURIComponent(businessId)}/support-tickets`,
        {
          method: "POST",
          headers: { "X-Business-ID": businessId },
          body: JSON.stringify(data),
        },
        supportTicketSchema
      ),
  },

  contact: {
    submit: (data: ContactInquiryInput): Promise<ContactInquiryResult> =>
      request(
        "/api/v1/contact",
        {
          method: "POST",
          body: JSON.stringify(data),
        },
        contactInquiryResponseSchema
      ),
  },
};
