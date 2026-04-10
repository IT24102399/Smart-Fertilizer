/**
 * Matches backend rules: cancel only while order is confirmed (or legacy `processing`),
 * before out_for_delivery / delivered / cancelled.
 */
export function isFertilizerOrderCancellableStatus(status: string | undefined): boolean {
  if (!status) return false
  const s = status.trim().toLowerCase()
  return s === 'confirmed' || s === 'processing'
}
