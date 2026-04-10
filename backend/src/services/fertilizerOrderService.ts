import mongoose from 'mongoose'

import {
  FERTILIZER_CATALOG,
  FERTILIZER_DELIVERY_RS,
  isKnownFertilizerProductId,
} from '../constants/fertilizerCatalog'
import { FertilizerDistrictLogisticsModel } from '../models/FertilizerDistrictLogistics'
import { FertilizerOrderModel } from '../models/FertilizerOrder'
import { FertilizerStockModel } from '../models/FertilizerStock'

export class InsufficientStockError extends Error {
  constructor(public productId: string) {
    super(`Insufficient stock for ${productId}.`)
    this.name = 'InsufficientStockError'
  }
}

export function sanitizeOrderItems(raw: unknown): { productId: string; qtyKg: number }[] {
  if (!Array.isArray(raw)) return []
  const out: { productId: string; qtyKg: number }[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const productId = (row as { productId?: unknown }).productId
    const qtyKg = (row as { qtyKg?: unknown }).qtyKg
    if (typeof productId !== 'string' || !productId.trim()) continue
    if (typeof qtyKg !== 'number' || !Number.isFinite(qtyKg) || qtyKg <= 0) continue
    if (!isKnownFertilizerProductId(productId.trim())) continue
    const q = Math.min(9999, Math.max(0.5, qtyKg))
    out.push({ productId: productId.trim(), qtyKg: Math.round(q * 100) / 100 })
  }
  return out
}

export function mergeFertilizerLineQty(items: { productId: string; qtyKg: number }[]) {
  const map = new Map<string, number>()
  for (const { productId, qtyKg } of items) {
    map.set(productId, (map.get(productId) ?? 0) + qtyKg)
  }
  return [...map.entries()].map(([productId, qtyKg]) => ({
    productId,
    qtyKg: Math.min(9999, Math.max(0.5, Math.round(qtyKg * 100) / 100)),
  }))
}

function categoryLabelForProductId(productId: string): string {
  if (productId === 'urea-46') return 'Nitrogen'
  if (productId === 'tsp-46') return 'Phosphorus'
  return 'Potassium'
}

export type OrderLineBuilt = {
  productId: string
  productName: string
  categoryLabel: string
  qtyKg: number
  pricePerKg: number
  lineTotal: number
}

export function buildOrderLinesFromMerged(
  merged: { productId: string; qtyKg: number }[],
  priceById: Map<string, number>,
): { orderLines: OrderLineBuilt[]; subtotalRs: number } {
  const orderLines: OrderLineBuilt[] = []
  let subtotalRs = 0
  for (const line of merged) {
    const cat = FERTILIZER_CATALOG[line.productId]
    const pricePerKg = priceById.get(line.productId) ?? cat.pricePerKg
    const lineTotal = Math.round(line.qtyKg * pricePerKg * 100) / 100
    subtotalRs = Math.round((subtotalRs + lineTotal) * 100) / 100
    orderLines.push({
      productId: line.productId,
      productName: cat.name,
      categoryLabel: categoryLabelForProductId(line.productId),
      qtyKg: line.qtyKg,
      pricePerKg,
      lineTotal,
    })
  }
  return { orderLines, subtotalRs }
}

export async function ensureFertilizerStockRows(): Promise<void> {
  for (const productId of Object.keys(FERTILIZER_CATALOG)) {
    await FertilizerStockModel.updateOne(
      { productId },
      {
        $setOnInsert: {
          qtyKg: 0,
          pricePerKg: FERTILIZER_CATALOG[productId]?.pricePerKg ?? 0,
        },
      },
      { upsert: true },
    )
  }
}

async function rollbackStock(decremented: { productId: string; qtyKg: number }[]) {
  for (const d of [...decremented].reverse()) {
    await FertilizerStockModel.updateOne({ productId: d.productId }, { $inc: { qtyKg: d.qtyKg } })
  }
}

/**
 * Atomically reserves stock per product; rolls back partial reservations on failure.
 */
export async function reserveStockForLines(
  merged: { productId: string; qtyKg: number }[],
): Promise<void> {
  await ensureFertilizerStockRows()
  const decremented: { productId: string; qtyKg: number }[] = []
  try {
    for (const line of merged) {
      const r = await FertilizerStockModel.findOneAndUpdate(
        { productId: line.productId, qtyKg: { $gte: line.qtyKg } },
        { $inc: { qtyKg: -line.qtyKg } },
        { returnDocument: 'after' },
      ).lean()
      if (!r) {
        throw new InsufficientStockError(line.productId)
      }
      decremented.push({ productId: line.productId, qtyKg: line.qtyKg })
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

export async function estimatedDeliveryForDistrict(district: string): Promise<Date | null> {
  const distLog = await FertilizerDistrictLogisticsModel.findOne({ district: district.trim() }).lean()
  if (
    distLog?.defaultLeadDays != null &&
    typeof distLog.defaultLeadDays === 'number' &&
    Number.isFinite(distLog.defaultLeadDays) &&
    distLog.defaultLeadDays >= 0
  ) {
    return new Date(Date.now() + distLog.defaultLeadDays * 24 * 60 * 60 * 1000)
  }
  return null
}

export type CreateFertilizerOrderResult = {
  doc: InstanceType<typeof FertilizerOrderModel>
  orderLines: OrderLineBuilt[]
}

/** JSON shape returned by POST /api/fertilizer/orders and POST /api/admin/fertilizer-orders */
export function formatFertilizerOrderHttpResponse(
  doc: InstanceType<typeof FertilizerOrderModel>,
  orderLines: OrderLineBuilt[],
) {
  return {
    orderCode: doc.orderCode,
    orderDate: doc.createdAt?.toISOString?.() ?? new Date().toISOString(),
    lines: orderLines.map((l) => ({
      name: l.productName,
      qtyKg: l.qtyKg,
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

export async function listFertilizerStockWithCatalog(): Promise<
  { productId: string; name: string; pricePerKg: number; qtyKg: number }[]
> {
  await ensureFertilizerStockRows()
  const rows = await FertilizerStockModel.find({}).lean()
  const byId = new Map(rows.map((r) => [r.productId, r]))
  return Object.entries(FERTILIZER_CATALOG).map(([productId, cat]) => ({
    productId,
    name: cat.name,
    pricePerKg: Number.isFinite((byId.get(productId) as any)?.pricePerKg)
      ? Number((byId.get(productId) as any)?.pricePerKg)
      : cat.pricePerKg,
    qtyKg: byId.get(productId)?.qtyKg ?? 0,
  }))
}

async function getFertilizerPriceById(productIds: string[]): Promise<Map<string, number>> {
  await ensureFertilizerStockRows()
  const unique = [...new Set(productIds.filter(Boolean))]
  if (!unique.length) return new Map()
  const rows = await FertilizerStockModel.find({ productId: { $in: unique } }).select('productId pricePerKg').lean()
  const byProductId = new Map(
    (rows as { productId?: string; pricePerKg?: unknown }[]).map((r) => [
      String(r.productId ?? ''),
      r.pricePerKg,
    ]),
  )
  const out = new Map<string, number>()
  for (const pid of unique) {
    const stored = byProductId.get(pid)
    const fallback = FERTILIZER_CATALOG[pid]?.pricePerKg ?? 0
    out.set(
      pid,
      typeof stored === 'number' && Number.isFinite(stored as number) ? (stored as number) : fallback,
    )
  }
  return out
}

export async function createFertilizerOrderAfterStockReserved(
  orderLines: OrderLineBuilt[],
  shipping: ShippingPayload,
  payment: PaymentPayload,
  userId: mongoose.Types.ObjectId | undefined,
): Promise<CreateFertilizerOrderResult> {
  const discountRs = 0
  const shippingRs = FERTILIZER_DELIVERY_RS
  const subtotalRs = Math.round(orderLines.reduce((s, l) => s + l.lineTotal, 0) * 100) / 100
  const totalRs = Math.round((subtotalRs - discountRs + shippingRs) * 100) / 100
  const orderCode = `GS-${Date.now().toString(36).toUpperCase()}`
  const estimatedDeliveryAt = await estimatedDeliveryForDistrict(shipping.district)

  const doc = await FertilizerOrderModel.create({
    orderCode,
    userId,
    lines: orderLines,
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
    estimatedDeliveryAt,
    fulfillmentEvents: [
      {
        at: new Date(),
        status: 'confirmed',
        message: 'Your order was received.',
      },
    ],
  })
  return { doc, orderLines }
}

/** Full flow: merge lines, reserve stock, create order. Rolls back stock if create fails. */
export async function placeFertilizerOrderFromBody(
  body: Record<string, unknown>,
  userId: mongoose.Types.ObjectId | undefined,
): Promise<CreateFertilizerOrderResult> {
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

  const linesIn = sanitizeOrderItems(rawLines)
  if (linesIn.length === 0) {
    const err = new Error('No valid products in order.') as Error & { status?: number }
    err.status = 400
    throw err
  }

  const merged = mergeFertilizerLineQty(linesIn)
  const productIds = merged.map((m) => m.productId)
  const priceById = await getFertilizerPriceById(productIds)
  const { orderLines } = buildOrderLinesFromMerged(merged, priceById)

  await reserveStockForLines(merged)

  try {
    return await createFertilizerOrderAfterStockReserved(orderLines, parsed.shipping, parsed.payment, userId)
  } catch (e) {
    await rollbackStock(merged.map((m) => ({ productId: m.productId, qtyKg: m.qtyKg })))
    throw e
  }
}
