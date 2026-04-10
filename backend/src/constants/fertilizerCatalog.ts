/** Server-side catalog for price validation (keep in sync with frontend `fertilizerProducts.ts`). */
export const FERTILIZER_CATALOG: Record<
  string,
  { name: string; pricePerKg: number }
> = {
  'urea-46': { name: 'Urea (46% N)', pricePerKg: 360 },
  'tsp-46': { name: 'Triple Super Phosphate (TSP)', pricePerKg: 320 },
  'mop-60': { name: 'Muriate of Potash (MOP)', pricePerKg: 300 },
}

export const FERTILIZER_DELIVERY_RS = 350

export function isKnownFertilizerProductId(id: string): id is keyof typeof FERTILIZER_CATALOG {
  return id in FERTILIZER_CATALOG
}
