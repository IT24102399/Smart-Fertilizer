import type { AgriCatalogCategory } from '../models/AgriCatalogProduct'

export function defaultAgriSellerCommissionPercent(): number {
  const raw = process.env.AGRI_SELLER_COMMISSION_PERCENT
  const n = raw !== undefined && raw !== '' ? parseFloat(String(raw)) : NaN
  if (!Number.isFinite(n) || n < 0) return 10
  return n
}

export function buyerPriceFromSellerBase(sellerBase: number, commissionPercent: number): number {
  const mult = 1 + commissionPercent / 100
  return Math.round(sellerBase * mult * 100) / 100
}

export function slugifyProductId(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function categoryLabelFor(cat: AgriCatalogCategory) {
  return cat === 'paddy-seeds' ? 'Paddy Seeds' : 'Agricultural Tools'
}
