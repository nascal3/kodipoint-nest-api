import { Temporal } from '@js-temporal/polyfill';

/*
 * Prisma 8 returns Temporal values for date/time columns. They must
 * never be coerced with `new Date(obj)` or arithmetic — convert them
 * explicitly instead.
 */
type TemporalDateLike =
  | Temporal.PlainDate
  | Temporal.PlainDateTime
  | Temporal.Instant
  | Temporal.ZonedDateTime;

function toJsDate(value: Date | string | TemporalDateLike): Date {
  if (value instanceof Date) return value;
  if (value instanceof Temporal.PlainDate) {
    const [year, month, day] = value.toString().split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  if (value instanceof Temporal.PlainDateTime) {
    return new Date(value.toString());
  }
  if (
    value instanceof Temporal.Instant ||
    value instanceof Temporal.ZonedDateTime
  ) {
    return new Date(value.epochMilliseconds);
  }
  return new Date(value);
}

const INVOICE_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  ISSUED: 'Awaiting Payment',
  PARTIALLY_PAID: 'Partially Paid',
  PAID: 'Paid in Full',
  OVERDUE: 'Overdue',
  CANCELLED: 'Cancelled',
};

export function formatCurrency(
  amount: string | number | null | undefined,
  currency = 'KES',
) {
  if (amount === null || amount === undefined) {
    return `${currency} 0.00`;
  }
  const value = typeof amount === 'number' ? amount : Number(amount);
  if (Number.isNaN(value)) {
    return `${currency} 0.00`;
  }
  return `${currency} ${value.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Plain number with 2 decimals and thousand separators, no currency code.
 * Used for the large "TOTAL AMOUNT RECEIVED" figure in the receipt.
 */
export function formatAmount(
  amount: string | number | null | undefined,
): string {
  if (amount === null || amount === undefined) return '0.00';
  const value = typeof amount === 'number' ? amount : Number(amount);
  if (Number.isNaN(value)) return '0.00';
  return value.toLocaleString('en-KE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatDate(
  value: Date | string | TemporalDateLike | null | undefined,
  locale = 'en-GB',
) {
  if (!value) return '—';
  const date = toJsDate(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * e.g. "September 21, 2026, 12:00 UTC"
 */
export function formatDateTime(
  value: Date | string | TemporalDateLike | null | undefined,
): string {
  if (!value) return '—';
  const date = toJsDate(value);
  if (Number.isNaN(date.getTime())) return '—';

  const day = date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  });

  return `${day}, ${time} UTC`;
}

export function managerFullName(manager: {
  firstName: string;
  lastName: string;
}) {
  return `${manager.firstName} ${manager.lastName}`.trim();
}

export function tenantFullName(tenant: {
  firstName: string;
  lastName: string;
}) {
  return `${tenant.firstName} ${tenant.lastName}`.trim();
}

export function formatInvoiceStatus(status: string | null | undefined) {
  if (!status) return '—';

  const normalised = String(status).trim().toUpperCase();

  if (INVOICE_STATUS_LABELS[normalised]) {
    return INVOICE_STATUS_LABELS[normalised];
  }

  // Fallback: SNAKE_CASE → Title Case
  return normalised
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export interface InvoiceStatusBadge {
  text: string;
  background: string;
  border: string;
}

const INVOICE_STATUS_BADGES: Record<string, InvoiceStatusBadge> = {
  DRAFT: { text: '#475569', background: '#f1f5f9', border: '#cbd5e1' },
  ISSUED: { text: '#2563eb', background: '#eff6ff', border: '#bfdbfe' },
  PARTIALLY_PAID: {
    text: '#92400e',
    background: '#fffbeb',
    border: '#fde68a',
  },
  PAID: { text: '#047857', background: '#ecfdf5', border: '#a7f3d0' },
  OVERDUE: { text: '#b91c1c', background: '#fef2f2', border: '#fecaca' },
  CANCELLED: { text: '#6b21a8', background: '#faf5ff', border: '#e9d5ff' },
};

export function invoiceStatusBadge(
  status: string | null | undefined,
): InvoiceStatusBadge {
  const normalised = String(status ?? '')
    .trim()
    .toUpperCase();
  return INVOICE_STATUS_BADGES[normalised] ?? INVOICE_STATUS_BADGES.DRAFT;
}

export function invoiceStatusColor(status: string | null | undefined): string {
  return invoiceStatusBadge(status).text;
}

/* ============================================================
 * Payment status labels
 * ============================================================ */

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Payment Pending',
  PROCESSING: 'Payment Processing',
  SUCCESSFUL: 'Payment Successful',
  COMPLETED: 'Payment Successful',
  CONFIRMED: 'Payment Successful',
  FAILED: 'Payment Failed',
  DECLINED: 'Payment Declined',
  CANCELLED: 'Payment Cancelled',
  REFUNDED: 'Payment Refunded',
  REVERSED: 'Payment Reversed',
};

export function formatPaymentStatus(status: string | null | undefined): string {
  if (!status) return '—';

  const normalised = String(status).trim().toUpperCase();
  if (PAYMENT_STATUS_LABELS[normalised]) {
    return PAYMENT_STATUS_LABELS[normalised];
  }

  return normalised
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

export function paymentStatusColor(status: string | null | undefined): string {
  const s = String(status ?? '')
    .trim()
    .toUpperCase();
  switch (s) {
    case 'SUCCESSFUL':
    case 'COMPLETED':
    case 'CONFIRMED':
      return '#059669';
    case 'FAILED':
    case 'DECLINED':
      return '#dc2626';
    case 'PENDING':
    case 'PROCESSING':
      return '#d97706';
    case 'CANCELLED':
    case 'REFUNDED':
    case 'REVERSED':
      return '#6b7280';
    default:
      return '#111827';
  }
}
