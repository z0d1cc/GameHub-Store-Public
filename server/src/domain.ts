export const GENRES = [
  "Action",
  "Adventure",
  "Sports",
  "Racing",
  "Fighting",
  "Open World",
  "Horror",
  "RPG",
] as const;

export type Genre = (typeof GENRES)[number];

export const AVAILABILITIES = ["available", "limited", "unavailable"] as const;
export type Availability = (typeof AVAILABILITIES)[number];

export const CURRENCIES = ["DZD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const ORDER_STATUSES = [
  "pending",
  "queued",
  "preparing",
  "ready",
  "completed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Request received",
  queued: "In queue",
  preparing: "Preparing",
  ready: "Ready for customer",
  completed: "Collected",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUSES = [
  "unpaid",
  "partially_paid",
  "paid",
  "refunded",
  "cancelled",
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid",
  refunded: "Refunded",
  cancelled: "Payment cancelled",
};

export const IDENTIFICATION_STATUSES = ["confirmed", "needs_identification"] as const;
export type IdentificationStatus = (typeof IDENTIFICATION_STATUSES)[number];

export const DRIVE_STATUSES = ["connected", "disconnected"] as const;

/** Statuses that still sit in the working queue. */
export const QUEUE_STATUSES: OrderStatus[] = ["pending", "queued", "preparing"];

/** A request moves forward one step at a time, or is cancelled. */
export const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["queued", "cancelled"],
  queued: ["preparing", "cancelled"],
  preparing: ["ready", "cancelled"],
  ready: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isPaymentStatus(value: string): value is PaymentStatus {
  return (PAYMENT_STATUSES as readonly string[]).includes(value);
}

export function isGenre(value: string): value is Genre {
  return (GENRES as readonly string[]).includes(value);
}

export function isAvailability(value: string): value is Availability {
  return (AVAILABILITIES as readonly string[]).includes(value);
}
