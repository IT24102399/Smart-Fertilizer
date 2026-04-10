/**
 * Matches backend rules for agri (seeds/tools) order cancellation.
 * Cancel is only allowed before dispatch (i.e. while still confirmed).
 */
export function isAgriOrderCancellableStatus(status: string | undefined): boolean {
  if (!status) return false
  const s = status.trim().toLowerCase()
  return s === 'confirmed' || s === 'processing'
}

