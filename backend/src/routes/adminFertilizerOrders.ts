import type { Router } from 'express'
import mongoose from 'mongoose'

import { isKnownFertilizerProductId } from '../constants/fertilizerCatalog'
import {
  ADMIN_FERTILIZER_NEXT_STATUSES,
  FERTILIZER_ORDER_STATUSES,
  normalizeFertilizerOrderStatus,
  type FertilizerOrderStatus,
} from '../constants/fertilizerOrderStatus'
import { requireAdmin } from '../middleware/requireAdmin'
import { FertilizerOrderModel } from '../models/FertilizerOrder'
import { FertilizerStockModel } from '../models/FertilizerStock'
import { UserModel } from '../models/User'
import {
  formatFertilizerOrderHttpResponse,
  InsufficientStockError,
  listFertilizerStockWithCatalog,
  placeFertilizerOrderFromBody,
} from '../services/fertilizerOrderService'
import { notifyUser } from '../services/notificationHelpers'

function startOfLocalDay(d: Date) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function startOfLocalMonth(d: Date) {
  const x = new Date(d.getFullYear(), d.getMonth(), 1)
  x.setHours(0, 0, 0, 0)
  return x
}

function mapUserFromDoc(doc: Record<string, unknown>) {
  const raw = doc.userId
  if (raw && typeof raw === 'object' && '_id' in raw) {
    const u = raw as { _id?: unknown; name?: string; email?: string; phone?: string }
    return {
      id: String(u._id),
      name: u.name ?? '',
      email: u.email ?? '',
      phone: u.phone ?? '',
    }
  }
  if (mongoose.isValidObjectId(raw)) {
    return { id: String(raw), name: '', email: '', phone: '' }
  }
  return null
}

function mapAdminOrder(doc: Record<string, unknown>) {
  const shipping = doc.shipping as Record<string, unknown> | undefined
  return {
    id: String(doc._id),
    orderCode: doc.orderCode,
    createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : new Date().toISOString(),
    status: normalizeFertilizerOrderStatus(doc.status),
    estimatedDeliveryAt: doc.estimatedDeliveryAt
      ? new Date(doc.estimatedDeliveryAt as string | Date).toISOString()
      : null,
    trackingRef: typeof doc.trackingRef === 'string' ? doc.trackingRef : '',
    adminInternalNote: typeof doc.adminInternalNote === 'string' ? doc.adminInternalNote : '',
    subtotalRs: doc.subtotalRs,
    shippingRs: doc.shippingRs,
    discountRs: doc.discountRs,
    totalRs: doc.totalRs,
    lines: doc.lines,
    shipping,
    payment: doc.payment,
    fulfillmentEvents: Array.isArray(doc.fulfillmentEvents)
      ? doc.fulfillmentEvents.map((e: { at?: unknown; status?: unknown; message?: unknown }) => ({
          at: e.at ? new Date(e.at as string | Date).toISOString() : new Date().toISOString(),
          status: String(e.status ?? ''),
          message: typeof e.message === 'string' ? e.message : undefined,
        }))
      : [],
    user: mapUserFromDoc(doc),
  }
}

export function attachAdminFertilizerRoutes(router: Router) {
  router.get('/fertilizer-stock', requireAdmin, async (_req, res) => {
    try {
      const products = await listFertilizerStockWithCatalog()
      return res.json({ products })
    } catch {
      return res.status(500).json({ message: 'Could not load stock.' })
    }
  })

  router.get('/fertilizer-order-stats', requireAdmin, async (_req, res) => {
    try {
      const [pendingOrders, outForDelivery, delivered] = await Promise.all([
        FertilizerOrderModel.countDocuments({ status: 'confirmed' }),
        FertilizerOrderModel.countDocuments({ status: 'out_for_delivery' }),
        FertilizerOrderModel.countDocuments({ status: 'delivered' }),
      ])

      return res.json({
        pendingOrders,
        outForDelivery,
        delivered,
      })
    } catch {
      return res.status(500).json({ message: 'Could not load stats.' })
    }
  })

  router.patch('/fertilizer-stock/:productId', requireAdmin, async (req, res) => {
    try {
      const raw = req.params.productId
      const productId = decodeURIComponent(Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '')).trim()
      if (!productId || !isKnownFertilizerProductId(productId)) {
        return res.status(400).json({ message: 'Invalid product.' })
      }
      const body = req.body as { qtyKg?: unknown; pricePerKg?: unknown }

      const q = body?.qtyKg
      const priceRaw = body?.pricePerKg

      const shouldUpdateQty = typeof q !== 'undefined'
      const shouldUpdatePrice = typeof priceRaw !== 'undefined'

      if (!shouldUpdateQty && !shouldUpdatePrice) {
        return res.status(400).json({ message: 'qtyKg or pricePerKg is required.' })
      }

      let qtyKg: number | null = null
      if (shouldUpdateQty) {
        if (typeof q !== 'number' || !Number.isFinite(q) || q < 0 || q > 999999) {
          return res.status(400).json({ message: 'qtyKg must be a number between 0 and 999999.' })
        }
        qtyKg = Math.round(q * 100) / 100
      }

      let pricePerKg: number | null = null
      if (shouldUpdatePrice) {
        if (typeof priceRaw !== 'number' || !Number.isFinite(priceRaw) || priceRaw < 0 || priceRaw > 999999) {
          return res.status(400).json({ message: 'pricePerKg must be a number between 0 and 999999.' })
        }
        pricePerKg = Math.round(priceRaw * 100) / 100
      }

      const setOps: Record<string, unknown> = { productId }
      if (qtyKg !== null) setOps.qtyKg = qtyKg
      if (pricePerKg !== null) setOps.pricePerKg = pricePerKg

      await FertilizerStockModel.updateOne(
        { productId },
        { $set: setOps },
        { upsert: true },
      )
      const products = await listFertilizerStockWithCatalog()
      const row = products.find((p) => p.productId === productId)
      return res.json({ product: row ?? { productId, name: '', pricePerKg: 0, qtyKg } })
    } catch {
      return res.status(500).json({ message: 'Could not update stock.' })
    }
  })

  router.post('/fertilizer-orders', requireAdmin, async (req, res) => {
    try {
      const body = { ...(req.body as Record<string, unknown>) }
      let userId: mongoose.Types.ObjectId | undefined
      if (body.userId !== undefined && body.userId !== null && String(body.userId).trim() !== '') {
        const uid = String(body.userId).trim()
        if (!mongoose.isValidObjectId(uid)) {
          return res.status(400).json({ message: 'Invalid userId.' })
        }
        const exists = await UserModel.findById(uid).select('_id').lean()
        if (!exists) return res.status(400).json({ message: 'User not found.' })
        userId = new mongoose.Types.ObjectId(uid)
      }
      delete body.userId

      const { doc, orderLines } = await placeFertilizerOrderFromBody(body, userId)
      return res.status(201).json({ order: formatFertilizerOrderHttpResponse(doc, orderLines) })
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        return res.status(409).json({ message: err.message })
      }
      const status = (err as { status?: number }).status
      if (typeof status === 'number') {
        return res.status(status).json({ message: (err as Error).message })
      }
      return res.status(500).json({ message: 'Could not create order.' })
    }
  })

  router.get('/fertilizer-orders', requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
      const { status, district, search } = req.query as Record<string, string | undefined>
      const filter: Record<string, unknown> = {}
      if (status && status !== 'all') {
        filter.status = normalizeFertilizerOrderStatus(status)
      }
      if (district && district !== 'all') {
        filter['shipping.district'] = district
      }
      if (search && search.trim()) {
        const q = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        const rx = new RegExp(q, 'i')
        filter.$or = [
          { orderCode: rx },
          { 'shipping.email': rx },
          { 'shipping.phone': rx },
          { 'shipping.firstName': rx },
          { 'shipping.lastName': rx },
        ]
      }

      const total = await FertilizerOrderModel.countDocuments(filter)
      const docs = await FertilizerOrderModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email phone')
        .lean()

      const orders = docs.map((d) => mapAdminOrder(d as Record<string, unknown>))
      return res.json({ orders, total, page, limit })
    } catch {
      return res.status(500).json({ message: 'Could not load fertilizer orders.' })
    }
  })

  router.get('/fertilizer-orders/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid order id.' })
      }
      const doc = await FertilizerOrderModel.findById(id).populate('userId', 'name email phone').lean()
      if (!doc) return res.status(404).json({ message: 'Order not found.' })
      return res.json({ order: mapAdminOrder(doc as Record<string, unknown>) })
    } catch {
      return res.status(500).json({ message: 'Could not load order.' })
    }
  })

  router.patch('/fertilizer-orders/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid order id.' })
      }
      const body = req.body as Record<string, unknown>
      const doc = await FertilizerOrderModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Order not found.' })

      const current = normalizeFertilizerOrderStatus(doc.status)
      let nextStatus = current
      let statusChanged = false

      if (body.status !== undefined) {
        const requested = normalizeFertilizerOrderStatus(body.status)
        if (requested !== current) {
          const allowed = ADMIN_FERTILIZER_NEXT_STATUSES[current]
          if (!allowed.includes(requested)) {
            return res.status(400).json({
              message: `Cannot change status from ${current} to ${requested}.`,
            })
          }
          statusChanged = true
          nextStatus = requested
          doc.status = requested
          const msg =
            typeof body.publicMessage === 'string' && body.publicMessage.trim()
              ? body.publicMessage.trim().slice(0, 2000)
              : defaultStatusMessage(requested)
          doc.fulfillmentEvents = doc.fulfillmentEvents ?? []
          doc.fulfillmentEvents.push({
            at: new Date(),
            status: requested,
            message: msg,
          })
        }
      }

      if (body.estimatedDeliveryAt !== undefined) {
        if (body.estimatedDeliveryAt === null || body.estimatedDeliveryAt === '') {
          doc.set('estimatedDeliveryAt', null)
        } else {
          const d = new Date(String(body.estimatedDeliveryAt))
          if (!Number.isFinite(d.getTime())) {
            return res.status(400).json({ message: 'Invalid estimated delivery date.' })
          }
          doc.estimatedDeliveryAt = d
        }
      }

      if (body.trackingRef !== undefined) {
        doc.trackingRef = typeof body.trackingRef === 'string' ? body.trackingRef.trim().slice(0, 200) : ''
      }

      if (body.adminInternalNote !== undefined) {
        doc.adminInternalNote =
          typeof body.adminInternalNote === 'string' ? body.adminInternalNote.trim().slice(0, 4000) : ''
      }

      if (typeof body.publicMessage === 'string' && body.publicMessage.trim() && nextStatus === current) {
        doc.fulfillmentEvents = doc.fulfillmentEvents ?? []
        doc.fulfillmentEvents.push({
          at: new Date(),
          status: current,
          message: body.publicMessage.trim().slice(0, 2000),
        })
      }

      await doc.save()

      if (statusChanged && doc.userId) {
        const label = nextStatus.replace(/_/g, ' ')
        void notifyUser(String(doc.userId), {
          kind: 'fertilizer_order_status',
          title: 'Fertilizer order update',
          body: `Order #${doc.orderCode} is now ${label}.`,
          link: `/fertilizer-store/orders/${encodeURIComponent(doc.orderCode)}`,
        })
      }

      const fresh = await FertilizerOrderModel.findById(id).populate('userId', 'name email phone').lean()
      if (!fresh) return res.status(500).json({ message: 'Could not reload order.' })
      return res.json({ order: mapAdminOrder(fresh as Record<string, unknown>) })
    } catch {
      return res.status(500).json({ message: 'Could not update order.' })
    }
  })

  router.get('/fertilizer-order-statuses', requireAdmin, (_req, res) => {
    return res.json({ statuses: [...FERTILIZER_ORDER_STATUSES] })
  })
}

function defaultStatusMessage(s: FertilizerOrderStatus) {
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
