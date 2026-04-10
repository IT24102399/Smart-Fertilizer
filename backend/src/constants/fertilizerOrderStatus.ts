/**
 * Lifecycle for fertilizer store orders (admin + user tracking).
 * Linear flow: confirmed → out_for_delivery → delivered. Cancelled can end the flow early.
 * Legacy value `processing` in the database is normalized to `confirmed` for display and rules.
 */
export const FERTILIZER_ORDER_STATUSES = [
  'confirmed',
  'out_for_delivery',
  'delivered',
  'cancelled',
] as const

export type FertilizerOrderStatus = (typeof FERTILIZER_ORDER_STATUSES)[number]

const STATUS_SET = new Set<string>(FERTILIZER_ORDER_STATUSES)

export function normalizeFertilizerOrderStatus(raw: unknown): FertilizerOrderStatus {
  if (typeof raw === 'string') {
    const t = raw.trim().toLowerCase()
    if (t === 'processing') return 'confirmed'
    if (STATUS_SET.has(t)) return t as FertilizerOrderStatus
  }
  return 'confirmed'
}

/** Customers may cancel only while the order is still confirmed (before out for delivery). */
export function customerCanCancelFertilizerOrder(raw: unknown): boolean {
  return normalizeFertilizerOrderStatus(raw) === 'confirmed'
}

/** Allowed admin transitions from current status. */
export const ADMIN_FERTILIZER_NEXT_STATUSES: Record<FertilizerOrderStatus, FertilizerOrderStatus[]> = {
  confirmed: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}
