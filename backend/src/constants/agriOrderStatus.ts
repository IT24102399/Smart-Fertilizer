/**
 * Lifecycle for agri store orders (Seeds + Agri Tools).
 * Mirrors fertilizer admin workflow: confirmed → out_for_delivery → delivered.
 * Cancelled can end the flow early.
 */
export const AGRI_ORDER_STATUSES = ['confirmed', 'out_for_delivery', 'delivered', 'cancelled'] as const

export type AgriOrderStatus = (typeof AGRI_ORDER_STATUSES)[number]

const STATUS_SET = new Set<string>(AGRI_ORDER_STATUSES)

export function normalizeAgriOrderStatus(raw: unknown): AgriOrderStatus {
  if (typeof raw === 'string') {
    if (STATUS_SET.has(raw)) return raw as AgriOrderStatus
  }
  return 'confirmed'
}

/** Allowed admin transitions from current status. */
export const ADMIN_AGRI_NEXT_STATUSES: Record<AgriOrderStatus, AgriOrderStatus[]> = {
  confirmed: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}

export function defaultAgriStatusMessage(s: AgriOrderStatus) {
  switch (s) {
    case 'out_for_delivery':
      return 'Your order is out for delivery.'
    case 'delivered':
      return 'Your order has been delivered.'
    case 'cancelled':
      return 'This order was cancelled.'
    default:
      return 'Status updated.'
  }
}

