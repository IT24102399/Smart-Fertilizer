import type { CookieOptions } from 'express'
import { Router } from 'express'
import mongoose from 'mongoose'

import {
  customerCanCancelFertilizerOrder,
  normalizeFertilizerOrderStatus,
} from '../constants/fertilizerOrderStatus'
import { optionalUser } from '../middleware/optionalUser'
import { requireUser } from '../middleware/requireUser'
import { FertilizerCartModel } from '../models/FertilizerCart'
import { FertilizerDistrictLogisticsModel } from '../models/FertilizerDistrictLogistics'
import { FertilizerOrderModel } from '../models/FertilizerOrder'
import { FertilizerRecommendationModel } from '../models/FertilizerRecommendation'
import { FertilizerStockModel } from '../models/FertilizerStock'
import {
  formatFertilizerOrderHttpResponse,
  InsufficientStockError,
  mergeFertilizerLineQty,
  placeFertilizerOrderFromBody,
  sanitizeOrderItems,
  listFertilizerStockWithCatalog,
} from '../services/fertilizerOrderService'

export const fertilizerRouter = Router()

/**
 * Global inventory (kg) for each fertilizer product.
 * Used to prevent users from adding more than available stock.
 */
fertilizerRouter.get('/stock', requireUser, async (_req, res) => {
  try {
    const products = await listFertilizerStockWithCatalog()
    return res.json({ products })
  } catch {
    return res.status(500).json({ message: 'Could not load fertilizer stock.' })
  }
})

const ML_SERVICE_URL = (process.env.ML_SERVICE_URL || 'http://127.0.0.1:5050').replace(/\/$/, '')

/** Proxy to Python ML service (Fertilizer_Recommandation.ipynb model). */
fertilizerRouter.get('/recommend', async (_req, res) => {
  try {
    const r = await fetch(`${ML_SERVICE_URL}/meta`)
    const data = (await r.json()) as unknown
    return res.status(r.status).json(data)
  } catch {
    return res.status(503).json({
      message: 'ML recommendation service is not running.',
      hint: 'Start: cd ml_service && pip install -r requirements.txt && python app.py',
    })
  }
})

fertilizerRouter.post('/recommend', async (req, res) => {
  try {
    const r = await fetch(`${ML_SERVICE_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body ?? {}),
    })
    const data = (await r.json()) as unknown
    return res.status(r.status).json(data)
  } catch {
    return res.status(503).json({
      message: 'ML recommendation service is not running.',
      hint: 'Start: cd ml_service && pip install -r requirements.txt && python app.py',
    })
  }
})

const AGRO_ZONES = new Set(['Wet', 'Dry', 'Intermediate'])
const SEASONS = new Set(['maha', 'yala'])

function numOk(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

/** List saved ML fertilizer recommendations for the signed-in user. */
fertilizerRouter.get('/recommendations/me', requireUser, async (_req, res) => {
  try {
    const userId = res.locals.user?.sub as string | undefined
    if (!userId) return res.status(401).json({ message: 'Unauthorized.' })

    const rows = await FertilizerRecommendationModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()

    const recommendations = rows.map((r) => ({
      id: String(r._id),
      district: r.district,
      agroZone: r.agroZone,
      season: r.season,
      soilPh: r.soilPh,
      totalNPercent: r.totalNPercent,
      availablePMgkg: r.availablePMgkg,
      availableKMgkg: r.availableKMgkg,
      organicCarbonPercent: r.organicCarbonPercent,
      rainfall30dMm: r.rainfall30dMm,
      temperatureMeanC: r.temperatureMeanC,
      ureaKgHa: r.ureaKgHa,
      tspKgHa: r.tspKgHa,
      mopKgHa: r.mopKgHa,
      createdAt:
        r.createdAt instanceof Date ? r.createdAt.toISOString() : new Date(String(r.createdAt)).toISOString(),
    }))

    return res.json({ recommendations })
  } catch {
    return res.status(500).json({ message: 'Could not load saved recommendations.' })
  }
})

/** Persist one recommendation after a successful model prediction (same fields as /predict input + rates). */
fertilizerRouter.post('/recommendations/me', requireUser, async (req, res) => {
  try {
    const userId = res.locals.user?.sub as string | undefined
    if (!userId) return res.status(401).json({ message: 'Unauthorized.' })

    const b = req.body as Record<string, unknown>
    const district = typeof b.district === 'string' ? b.district.trim() : ''
    const agroZone = typeof b.agroZone === 'string' ? b.agroZone.trim() : ''
    const season = typeof b.season === 'string' ? b.season.trim().toLowerCase() : ''

    if (!district) return res.status(400).json({ message: 'District is required.' })
    if (!AGRO_ZONES.has(agroZone)) return res.status(400).json({ message: 'Invalid agro-climatic zone.' })
    if (!SEASONS.has(season)) return res.status(400).json({ message: 'Invalid season.' })

    const soilPh = b.soilPh
    const totalNPercent = b.totalNPercent
    const availablePMgkg = b.availablePMgkg
    const availableKMgkg = b.availableKMgkg
    const organicCarbonPercent = b.organicCarbonPercent
    const rainfall30dMm = b.rainfall30dMm
    const temperatureMeanC = b.temperatureMeanC
    const ureaKgHa = b.ureaKgHa
    const tspKgHa = b.tspKgHa
    const mopKgHa = b.mopKgHa

    if (
      !numOk(soilPh) ||
      !numOk(totalNPercent) ||
      !numOk(availablePMgkg) ||
      !numOk(availableKMgkg) ||
      !numOk(organicCarbonPercent) ||
      !numOk(rainfall30dMm) ||
      !numOk(temperatureMeanC) ||
      !numOk(ureaKgHa) ||
      !numOk(tspKgHa) ||
      !numOk(mopKgHa)
    ) {
      return res.status(400).json({ message: 'All numeric fields must be valid numbers.' })
    }

    const doc = await FertilizerRecommendationModel.create({
      userId,
      district,
      agroZone,
      season,
      soilPh,
      totalNPercent,
      availablePMgkg,
      availableKMgkg,
      organicCarbonPercent,
      rainfall30dMm,
      temperatureMeanC,
      ureaKgHa,
      tspKgHa,
      mopKgHa,
    })

    return res.status(201).json({
      recommendation: {
        id: String(doc._id),
        district: doc.district,
        agroZone: doc.agroZone,
        season: doc.season,
        soilPh: doc.soilPh,
        totalNPercent: doc.totalNPercent,
        availablePMgkg: doc.availablePMgkg,
        availableKMgkg: doc.availableKMgkg,
        organicCarbonPercent: doc.organicCarbonPercent,
        rainfall30dMm: doc.rainfall30dMm,
        temperatureMeanC: doc.temperatureMeanC,
        ureaKgHa: doc.ureaKgHa,
        tspKgHa: doc.tspKgHa,
        mopKgHa: doc.mopKgHa,
        createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : new Date().toISOString(),
      },
    })
  } catch {
    return res.status(500).json({ message: 'Could not save recommendation.' })
  }
})

const CART_COOKIE = 'fertilizer_cart_id'

function cartCookieOptions(): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production'
  const maxAge = 400 * 24 * 60 * 60
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge,
  }
}

function mapFulfillmentEvents(raw: unknown) {
  if (!Array.isArray(raw)) return []
  return raw.map((e) => {
    const row = e as { at?: Date; status?: string; message?: string | null }
    return {
      at: row.at ? new Date(row.at).toISOString() : new Date().toISOString(),
      status: normalizeFertilizerOrderStatus(row.status),
      message: typeof row.message === 'string' ? row.message : undefined,
    }
  })
}

async function districtLogisticsSummary(district: string) {
  const row = await FertilizerDistrictLogisticsModel.findOne({ district: district.trim() }).lean()
  if (!row) return null
  return {
    hubName: row.hubName ?? '',
    contactPhone: row.contactPhone ?? '',
    notes: row.notes ?? '',
    defaultLeadDays: row.defaultLeadDays ?? null,
  }
}

function mapOrderToUserPublic(
  doc: Record<string, unknown>,
  districtLogistics: Awaited<ReturnType<typeof districtLogisticsSummary>>,
) {
  const linesRaw = doc.lines as
    | Array<{
        productId: string
        productName: string
        categoryLabel?: string
        qtyKg: number
        pricePerKg: number
        lineTotal: number
      }>
    | undefined
  const eventsRaw = doc.fulfillmentEvents

  return {
    id: String(doc._id),
    orderCode: typeof doc.orderCode === 'string' ? doc.orderCode : '',
    createdAt:
      doc.createdAt instanceof Date
        ? doc.createdAt.toISOString()
        : doc.createdAt
          ? new Date(doc.createdAt as string | Date).toISOString()
          : new Date().toISOString(),
    status: normalizeFertilizerOrderStatus(doc.status),
    estimatedDeliveryAt:
      doc.estimatedDeliveryAt instanceof Date
        ? doc.estimatedDeliveryAt.toISOString()
        : doc.estimatedDeliveryAt
          ? new Date(doc.estimatedDeliveryAt as string | Date).toISOString()
          : null,
    trackingRef: typeof doc.trackingRef === 'string' ? doc.trackingRef : '',
    subtotalRs: typeof doc.subtotalRs === 'number' ? doc.subtotalRs : 0,
    shippingRs: typeof doc.shippingRs === 'number' ? doc.shippingRs : 0,
    discountRs: typeof doc.discountRs === 'number' ? doc.discountRs : 0,
    totalRs: typeof doc.totalRs === 'number' ? doc.totalRs : 0,
    lines: (linesRaw ?? []).map((l) => ({
      productId: l.productId,
      productName: l.productName,
      categoryLabel: l.categoryLabel,
      qtyKg: l.qtyKg,
      pricePerKg: l.pricePerKg,
      lineTotal: l.lineTotal,
    })),
    shipping: doc.shipping as Record<string, unknown> | undefined,
    payment: doc.payment as Record<string, unknown> | undefined,
    fulfillmentEvents: (() => {
      const ev = mapFulfillmentEvents(eventsRaw)
      if (ev.length > 0) return ev
      const st = normalizeFertilizerOrderStatus(doc.status)
      const created =
        doc.createdAt instanceof Date
          ? doc.createdAt.toISOString()
          : doc.createdAt
            ? new Date(doc.createdAt as string | Date).toISOString()
            : new Date().toISOString()
      return [{ at: created, status: st, message: 'Order on file.' }]
    })(),
    districtLogistics,
    canCancel: customerCanCancelFertilizerOrder(doc.status),
  }
}

fertilizerRouter.get('/orders/me', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user?.sub
    if (!sub || !mongoose.isValidObjectId(sub)) {
      return res.status(401).json({ message: 'Unauthorized.' })
    }
    const userId = new mongoose.Types.ObjectId(sub)
    const docs = await FertilizerOrderModel.find({ userId })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()

    const orders = await Promise.all(
      docs.map(async (doc) => {
        const rec = doc as Record<string, unknown>
        const ship = rec.shipping as { district?: string } | undefined
        const d = ship?.district ?? ''
        const districtLogistics = d ? await districtLogisticsSummary(d) : null
        return mapOrderToUserPublic(rec, districtLogistics)
      }),
    )

    return res.json({ orders })
  } catch {
    return res.status(500).json({ message: 'Could not load orders.' })
  }
})

fertilizerRouter.get('/orders/by-code/:orderCode', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user?.sub
    if (!sub || !mongoose.isValidObjectId(sub)) {
      return res.status(401).json({ message: 'Unauthorized.' })
    }
    const code = String(req.params.orderCode ?? '').trim()
    if (!code) return res.status(400).json({ message: 'Order code required.' })

    const doc = await FertilizerOrderModel.findOne({ orderCode: code }).lean()
    if (!doc?.userId || String(doc.userId) !== sub) {
      return res.status(404).json({ message: 'Order not found.' })
    }

    const rec = doc as Record<string, unknown>
    const ship = rec.shipping as { district?: string } | undefined
    const d = ship?.district ?? ''
    const districtLogistics = d ? await districtLogisticsSummary(d) : null
    return res.json({ order: mapOrderToUserPublic(rec, districtLogistics) })
  } catch {
    return res.status(500).json({ message: 'Could not load order.' })
  }
})

/**
 * Customer self-service cancel: only allowed while status is confirmed (before out for delivery).
 */
fertilizerRouter.post('/orders/cancel-by-code/:orderCode', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user?.sub
    if (!sub || !mongoose.isValidObjectId(sub)) {
      return res.status(401).json({ message: 'Unauthorized.' })
    }
    const code = String(req.params.orderCode ?? '').trim()
    if (!code) return res.status(400).json({ message: 'Order code required.' })

    const doc = await FertilizerOrderModel.findOne({ orderCode: code })
    if (!doc?.userId || String(doc.userId) !== sub) {
      return res.status(404).json({ message: 'Order not found.' })
    }

    if (!customerCanCancelFertilizerOrder(doc.status)) {
      return res.status(403).json({
        message:
          'This order can no longer be cancelled online. It may already be out for delivery or delivered. Please contact support if you need help.',
      })
    }

    // Use plain saves (no multi-document transaction). MongoDB transactions require a replica set;
    // standalone/local dev MongoDB rejects them, which previously broke cancel with a generic 500.
    doc.status = 'cancelled'
    doc.fulfillmentEvents = doc.fulfillmentEvents ?? []
    doc.fulfillmentEvents.push({
      at: new Date(),
      status: 'cancelled',
      message: 'Order cancelled by customer.',
    })
    await doc.save()

    const linesRaw = Array.isArray(doc.lines) ? doc.lines : []
    const restore = mergeFertilizerLineQty(
      linesRaw.map((l) => ({
        productId: String((l as { productId?: unknown }).productId ?? ''),
        qtyKg: Number((l as { qtyKg?: unknown }).qtyKg ?? 0),
      })),
    ).filter((x) => x.productId && Number.isFinite(x.qtyKg) && x.qtyKg > 0)

    for (const r of restore) {
      await FertilizerStockModel.updateOne(
        { productId: r.productId },
        { $inc: { qtyKg: r.qtyKg } },
        { upsert: true },
      )
    }

    const lean = await FertilizerOrderModel.findById(doc._id).lean()
    if (!lean) return res.status(500).json({ message: 'Could not reload order.' })
    const rec = lean as Record<string, unknown>
    const ship = rec.shipping as { district?: string } | undefined
    const d = ship?.district ?? ''
    const districtLogistics = d ? await districtLogisticsSummary(d) : null
    return res.json({ order: mapOrderToUserPublic(rec, districtLogistics) })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Fertilizer order cancel failed', err)
    return res.status(500).json({ message: 'Could not cancel order.' })
  }
})

/** Cart is stored per logged-in user (MongoDB userId). */
fertilizerRouter.get('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    const cart = await FertilizerCartModel.findOne({ userId }).select('items').lean()
    return res.json({ items: cart?.items ?? [] })
  } catch {
    return res.status(500).json({ message: 'Could not load cart.' })
  }
})

fertilizerRouter.put('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    const items = mergeFertilizerLineQty(sanitizeOrderItems(req.body?.items))

    await FertilizerCartModel.findOneAndUpdate(
      { userId },
      { $set: { items, userId } },
      { upsert: true, returnDocument: 'after' },
    )

    const doc = await FertilizerCartModel.findOne({ userId }).lean()
    res.clearCookie(CART_COOKIE, { path: '/' })
    return res.json({ items: doc?.items ?? [] })
  } catch {
    return res.status(500).json({ message: 'Could not save cart.' })
  }
})

fertilizerRouter.delete('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    await FertilizerCartModel.findOneAndUpdate({ userId }, { $set: { items: [] } })
    res.clearCookie(CART_COOKIE, { path: '/' })
    return res.status(204).end()
  } catch {
    return res.status(500).json({ message: 'Could not clear cart.' })
  }
})

fertilizerRouter.post('/orders', optionalUser, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>
    const userSub = res.locals.user?.sub
    const userId =
      userSub && mongoose.isValidObjectId(userSub) ? new mongoose.Types.ObjectId(userSub) : undefined

    const { doc, orderLines } = await placeFertilizerOrderFromBody(body, userId)

    if (userSub && mongoose.isValidObjectId(userSub)) {
      await FertilizerCartModel.findOneAndUpdate(
        { userId: new mongoose.Types.ObjectId(userSub) },
        { $set: { items: [] } },
      )
    }

    return res.status(201).json({
      order: formatFertilizerOrderHttpResponse(doc, orderLines),
    })
  } catch (err) {
    if (err instanceof InsufficientStockError) {
      return res.status(409).json({ message: err.message })
    }
    const status = (err as { status?: number }).status
    if (typeof status === 'number') {
      return res.status(status).json({ message: (err as Error).message })
    }
    // eslint-disable-next-line no-console
    console.error('Fertilizer order error', err)
    return res.status(500).json({ message: 'Could not place order.' })
  }
})
