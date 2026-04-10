import mongoose from 'mongoose'

import { AGRI_DELIVERY_RS } from '../constants/agriCatalog'
import { AgriCartModel } from '../models/AgriCart'
import { AgriCatalogProductModel } from '../models/AgriCatalogProduct'
import { AgriOrderModel } from '../models/AgriOrder'
import { AgriStockModel } from '../models/AgriStock'

export class InsufficientStockError extends Error {
  constructor(public productId: string) {
    super(`Insufficient stock for ${productId}.`)
    this.name = 'InsufficientStockError'
  }
}

export type OrderLineBuilt = {
  productId: string
  productName: string
  categoryLabel: string
  unitLabel: string
  qtyUnits: number
  pricePerUnit: number
  lineTotal: number
}

let cachedActiveProductIds: { at: number; ids: Set<string> } | null = null
const CATALOG_CACHE_MS = 10_000

/** Call after catalog mutations so cart/checkout see new product IDs immediately. */
export function invalidateAgriCatalogIdCache() {
  cachedActiveProductIds = null
}

async function getKnownActiveProductIds() {
  const now = Date.now()
  if (cachedActiveProductIds && now - cachedActiveProductIds.at < CATALOG_CACHE_MS) return cachedActiveProductIds.ids

  const docs = await AgriCatalogProductModel.find({ active: true }).select('productId').lean()
  const ids = new Set((docs as { productId?: string }[]).map((d) => String(d.productId ?? '').trim()).filter(Boolean))
  cachedActiveProductIds = { at: now, ids }
  return ids
}

export async function sanitizeOrderItems(raw: unknown): Promise<{ productId: string; qtyUnits: number }[]> {
  if (!Array.isArray(raw)) return []
  const out: { productId: string; qtyUnits: number }[] = []
  const knownIds = await getKnownActiveProductIds()
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const productId = (row as { productId?: unknown }).productId
    const qtyUnits = (row as { qtyUnits?: unknown }).qtyUnits
    if (typeof productId !== 'string' || !productId.trim()) continue
    if (typeof qtyUnits !== 'number' || !Number.isFinite(qtyUnits) || qtyUnits <= 0) continue
    const pid = productId.trim()
    if (!knownIds.has(pid)) continue
    const q = Math.min(9999, Math.max(1, Math.round(qtyUnits)))
    out.push({ productId: pid, qtyUnits: q })
  }
  return out
}

export function mergeAgriLineQty(items: { productId: string; qtyUnits: number }[]) {
  const map = new Map<string, number>()
  for (const { productId, qtyUnits } of items) {
    map.set(productId, (map.get(productId) ?? 0) + qtyUnits)
  }
  return [...map.entries()].map(([productId, qtyUnits]) => ({
    productId,
    qtyUnits: Math.min(9999, Math.max(1, Math.round(qtyUnits))),
  }))
}

export function buildOrderLinesFromMerged(
  merged: { productId: string; qtyUnits: number }[],
  catalogById: Map<
    string,
    { name: string; categoryLabel: string; unitLabel: string; pricePerUnit: number }
  >,
) {
  const orderLines: OrderLineBuilt[] = []
  let subtotalRs = 0
  for (const line of merged) {
    const cat = catalogById.get(line.productId)
    if (!cat) continue
    const lineTotal = Math.round(line.qtyUnits * cat.pricePerUnit * 100) / 100
    subtotalRs = Math.round((subtotalRs + lineTotal) * 100) / 100
    orderLines.push({
      productId: line.productId,
      productName: cat.name,
      categoryLabel: cat.categoryLabel,
      unitLabel: cat.unitLabel,
      qtyUnits: line.qtyUnits,
      pricePerUnit: cat.pricePerUnit,
      lineTotal,
    })
  }
  return { orderLines, subtotalRs }
}

async function ensureAgriStockRowsForProductIds(productIds: string[]): Promise<void> {
  const unique = [...new Set(productIds.filter(Boolean))]
  for (const productId of unique) {
    await AgriStockModel.updateOne(
      { productId },
      // Default seed so the demo works without admin edits.
      { $setOnInsert: { qtyUnits: 100 } },
      { upsert: true },
    )
  }
}

async function rollbackStock(decremented: { productId: string; qtyUnits: number }[]) {
  for (const d of [...decremented].reverse()) {
    await AgriStockModel.updateOne({ productId: d.productId }, { $inc: { qtyUnits: d.qtyUnits } })
  }
}

/**
 * Atomically reserves stock per product; rolls back partial reservations on failure.
 */
export async function reserveStockForLines(
  merged: { productId: string; qtyUnits: number }[],
): Promise<void> {
  await ensureAgriStockRowsForProductIds(merged.map((m) => m.productId))
  const decremented: { productId: string; qtyUnits: number }[] = []
  try {
    for (const line of merged) {
      const r = await AgriStockModel.findOneAndUpdate(
        { productId: line.productId, qtyUnits: { $gte: line.qtyUnits } },
        { $inc: { qtyUnits: -line.qtyUnits } },
        { returnDocument: 'after' },
      ).lean()
      if (!r) throw new InsufficientStockError(line.productId)
      decremented.push({ productId: line.productId, qtyUnits: line.qtyUnits })
    }
  } catch (e) {
    await rollbackStock(decremented)
    throw e
  }
}

export type ShippingPayload = {
  firstName: string
  lastName: string
  phone: string
  email: string
  address: string
  address2: string
  district: string
  postal: string
  country: string
}

export type PaymentPayload = {
  label: string
  cardMasked?: string
  nameOnCard?: string
}

export function parseOrderShippingPayment(body: Record<string, unknown>): {
  ok: false
  status: number
  message: string
} | { ok: true; shipping: ShippingPayload; payment: PaymentPayload } {
  const shipping = body?.shipping as Record<string, unknown> | undefined
  const payment = body?.payment as Record<string, unknown> | undefined

  if (
    !shipping ||
    typeof shipping.firstName !== 'string' ||
    typeof shipping.lastName !== 'string' ||
    typeof shipping.phone !== 'string' ||
    typeof shipping.email !== 'string' ||
    typeof shipping.address !== 'string' ||
    typeof shipping.district !== 'string'
  ) {
    return { ok: false, status: 400, message: 'Incomplete shipping details.' }
  }

  if (!payment || typeof payment.label !== 'string') {
    return { ok: false, status: 400, message: 'Payment information required.' }
  }

  return {
    ok: true,
    shipping: {
      firstName: shipping.firstName.trim(),
      lastName: shipping.lastName.trim(),
      phone: String(shipping.phone).trim(),
      email: String(shipping.email).trim().toLowerCase(),
      address: String(shipping.address).trim(),
      address2: typeof shipping.address2 === 'string' ? shipping.address2.trim() : '',
      district: String(shipping.district).trim(),
      postal: typeof shipping.postal === 'string' ? shipping.postal.trim() : '',
      country: typeof shipping.country === 'string' ? shipping.country.trim() : 'Sri Lanka',
    },
    payment: {
      label: payment.label.trim(),
      cardMasked: typeof payment.cardMasked === 'string' ? payment.cardMasked : undefined,
      nameOnCard: typeof payment.nameOnCard === 'string' ? payment.nameOnCard : undefined,
    },
  }
}

export type CreateAgriOrderResult = {
  doc: InstanceType<typeof AgriOrderModel>
  orderLines: OrderLineBuilt[]
}

export function formatAgriOrderHttpResponse(doc: InstanceType<typeof AgriOrderModel>, orderLines: OrderLineBuilt[]) {
  return {
    orderCode: doc.orderCode,
    orderDate: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    lines: orderLines.map((l) => ({
      name: l.productName,
      qtyUnits: l.qtyUnits,
      unitLabel: l.unitLabel,
      lineTotal: l.lineTotal,
      categoryLabel: l.categoryLabel,
    })),
    shipping: doc.shipping,
    payment: doc.payment,
    subtotal: doc.subtotalRs,
    shippingCost: doc.shippingRs,
    discount: doc.discountRs,
    total: doc.totalRs,
  }
}

export async function listAgriStockWithCatalog(): Promise<
  { productId: string; name: string; categoryLabel: string; unitLabel: string; pricePerUnit: number; qtyUnits: number }[]
> {
  const products = await AgriCatalogProductModel.find({ active: true }).lean()
  const productIds = (products as { productId?: string }[]).map((p) => String(p.productId ?? '').trim()).filter(Boolean)

  await ensureAgriStockRowsForProductIds(productIds)

  const rows = await AgriStockModel.find({ productId: { $in: productIds } }).lean()
  const byId = new Map((rows as { productId?: string; qtyUnits?: number }[]).map((r) => [String(r.productId ?? ''), Number(r.qtyUnits ?? 0)]))

  return (products as Record<string, unknown>[]).map((p) => {
    const productId = String(p.productId ?? '')
    return {
      productId,
      name: String(p.name ?? ''),
      categoryLabel: String(p.categoryLabel ?? ''),
      unitLabel: String(p.unitLabel ?? ''),
      pricePerUnit: Number(p.pricePerUnit ?? 0),
      qtyUnits: byId.get(productId) ?? 0,
    }
  })
}

export async function createAgriOrderAfterStockReserved(
  orderLines: OrderLineBuilt[],
  shipping: ShippingPayload,
  payment: PaymentPayload,
  userId: mongoose.Types.ObjectId | undefined,
): Promise<CreateAgriOrderResult> {
  const discountRs = 0
  const shippingRs = AGRI_DELIVERY_RS
  const subtotalRs = Math.round(orderLines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100
  const totalRs = Math.round((subtotalRs - discountRs + shippingRs) * 100) / 100
  const orderCode = `AS-${Date.now().toString(36).toUpperCase()}`

  const doc = await AgriOrderModel.create({
    orderCode,
    userId,
    lines: orderLines.map((l) => ({
      productId: l.productId,
      productName: l.productName,
      categoryLabel: l.categoryLabel,
      qtyUnits: l.qtyUnits,
      pricePerUnit: l.pricePerUnit,
      lineTotal: l.lineTotal,
    })),
    shipping: {
      firstName: shipping.firstName,
      lastName: shipping.lastName,
      phone: shipping.phone,
      email: shipping.email,
      address: shipping.address,
      address2: shipping.address2,
      district: shipping.district,
      postal: shipping.postal,
      country: shipping.country,
    },
    payment: {
      label: payment.label,
      cardMasked: payment.cardMasked,
      nameOnCard: payment.nameOnCard,
    },
    subtotalRs,
    shippingRs,
    discountRs,
    totalRs,
    status: 'confirmed',
    fulfillmentEvents: [
      { at: new Date(), status: 'confirmed', message: 'Your order was received.' },
    ],
  })

  return { doc, orderLines }
}

export async function placeAgriOrderFromBody(
  body: Record<string, unknown>,
  userId: mongoose.Types.ObjectId | undefined,
): Promise<CreateAgriOrderResult> {
  const rawLines = body?.lines
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    const err = new Error('Order must include at least one line.') as Error & { status?: number }
    err.status = 400
    throw err
  }

  const parsed = parseOrderShippingPayment(body)
  if (!parsed.ok) {
    const err = new Error(parsed.message) as Error & { status?: number }
    err.status = parsed.status
    throw err
  }

  const linesIn = await sanitizeOrderItems(rawLines)
  if (linesIn.length === 0) {
    const err = new Error('No valid products in order.') as Error & { status?: number }
    err.status = 400
    throw err
  }

  const merged = mergeAgriLineQty(linesIn)
  const productIds = merged.map((m) => m.productId)
  const catDocs = await AgriCatalogProductModel.find({
    active: true,
    productId: { $in: productIds },
  }).lean()

  const catalogById = new Map<
    string,
    { name: string; categoryLabel: string; unitLabel: string; pricePerUnit: number }
  >(
    (catDocs as { productId?: string; name?: string; categoryLabel?: string; unitLabel?: string; pricePerUnit?: number }[]).map(
      (d) => [
        String(d.productId ?? ''),
        {
          name: String(d.name ?? ''),
          categoryLabel: String(d.categoryLabel ?? ''),
          unitLabel: String(d.unitLabel ?? ''),
          pricePerUnit: Number(d.pricePerUnit ?? 0),
        },
      ],
    ),
  )

  const { orderLines } = buildOrderLinesFromMerged(merged, catalogById)

  await reserveStockForLines(merged)

  try {
    return await createAgriOrderAfterStockReserved(orderLines, parsed.shipping, parsed.payment, userId)
  } catch (e) {
    // Best-effort rollback: restore reserved stock if order creation fails.
    await rollbackStock(merged.map((m) => ({ productId: m.productId, qtyUnits: m.qtyUnits })))
    throw e
  } finally {
    // Clear DB cart on success handled by the route (so it can check user identity).
  }
}

export async function clearAgriCartForUser(userId: mongoose.Types.ObjectId) {
  await AgriCartModel.findOneAndUpdate({ userId }, { $set: { items: [] } })
}

