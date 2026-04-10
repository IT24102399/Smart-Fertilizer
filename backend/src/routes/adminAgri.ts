import type { Router } from 'express'
import mongoose from 'mongoose'

import { requireAdmin } from '../middleware/requireAdmin'
import { AgriCatalogProductModel, type AgriCatalogCategory } from '../models/AgriCatalogProduct'
import { AgriStockModel } from '../models/AgriStock'
import { AgriOrderModel } from '../models/AgriOrder'
import {
  ADMIN_AGRI_NEXT_STATUSES,
  type AgriOrderStatus,
  AGRI_ORDER_STATUSES,
  normalizeAgriOrderStatus,
  defaultAgriStatusMessage,
} from '../constants/agriOrderStatus'
import { invalidateAgriCatalogIdCache } from '../services/agriOrderService'
import { notifyUser } from '../services/notificationHelpers'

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
    orderCode: String(doc.orderCode ?? ''),
    createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : new Date().toISOString(),
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : new Date().toISOString(),
    status: normalizeAgriOrderStatus(doc.status),
    estimatedDeliveryAt: doc.estimatedDeliveryAt
      ? new Date(doc.estimatedDeliveryAt as string | Date).toISOString()
      : null,
    trackingRef: typeof doc.trackingRef === 'string' ? doc.trackingRef : '',
    adminInternalNote: typeof doc.adminInternalNote === 'string' ? doc.adminInternalNote : '',
    subtotalRs: Number(doc.subtotalRs ?? 0),
    shippingRs: Number(doc.shippingRs ?? 0),
    discountRs: Number(doc.discountRs ?? 0),
    totalRs: Number(doc.totalRs ?? 0),
    lines: Array.isArray(doc.lines) ? (doc.lines as any[]).map((l) => ({
      productId: String(l.productId ?? ''),
      productName: String(l.productName ?? ''),
      categoryLabel: String(l.categoryLabel ?? ''),
      qtyUnits: Number(l.qtyUnits ?? 0),
      pricePerUnit: Number(l.pricePerUnit ?? 0),
      lineTotal: Number(l.lineTotal ?? 0),
    })) : [],
    shipping,
    payment: doc.payment as Record<string, unknown> | undefined,
    fulfillmentEvents: Array.isArray(doc.fulfillmentEvents)
      ? (doc.fulfillmentEvents as any[]).map((e) => ({
          at: e.at ? new Date(e.at as string | Date).toISOString() : new Date().toISOString(),
          status: String(e.status ?? ''),
          message: typeof e.message === 'string' ? e.message : undefined,
        }))
      : [],
    user: mapUserFromDoc(doc),
  }
}

function categoryLabelFor(cat: AgriCatalogCategory) {
  return cat === 'paddy-seeds' ? 'Paddy Seeds' : 'Agricultural Tools'
}

function catalogIsSellerManaged(c: { sellerId?: unknown } | null | undefined): boolean {
  const sid = c && (c as { sellerId?: unknown }).sellerId
  return sid != null && String(sid).length > 0
}

function slugifyProductId(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function attachAdminAgriRoutes(router: Router) {
  router.get('/agri-order-stats', requireAdmin, async (_req, res) => {
    try {
      const [confirmed, outForDelivery, delivered, cancelled] = await Promise.all([
        AgriOrderModel.countDocuments({ status: 'confirmed' }),
        AgriOrderModel.countDocuments({ status: 'out_for_delivery' }),
        AgriOrderModel.countDocuments({ status: 'delivered' }),
        AgriOrderModel.countDocuments({ status: 'cancelled' }),
      ])

      return res.json({ confirmed, outForDelivery, delivered, cancelled })
    } catch {
      return res.status(500).json({ message: 'Could not load agri order stats.' })
    }
  })

  router.get('/agri-orders', requireAdmin, async (req, res) => {
    try {
      const page = Math.max(1, parseInt(String(req.query.page || '1'), 10) || 1)
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit || '20'), 10) || 20))
      const { status, district, search } = req.query as Record<string, string | undefined>

      const filter: Record<string, unknown> = {}
      if (status && status !== 'all') filter.status = normalizeAgriOrderStatus(status)
      if (district && district !== 'all') filter['shipping.district'] = district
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

      const total = await AgriOrderModel.countDocuments(filter)
      const docs = await AgriOrderModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('userId', 'name email phone')
        .lean()

      const orders = docs.map((d) => mapAdminOrder(d as Record<string, unknown>))
      return res.json({ orders, total, page, limit })
    } catch {
      return res.status(500).json({ message: 'Could not load agri orders.' })
    }
  })

  router.get('/agri-orders/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid order id.' })

      const doc = await AgriOrderModel.findById(id).populate('userId', 'name email phone').lean()
      if (!doc) return res.status(404).json({ message: 'Order not found.' })

      return res.json({ order: mapAdminOrder(doc as Record<string, unknown>) })
    } catch {
      return res.status(500).json({ message: 'Could not load order.' })
    }
  })

  router.patch('/agri-orders/:id', requireAdmin, async (req, res) => {
    try {
      const id = req.params.id
      if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid order id.' })

      const doc = await AgriOrderModel.findById(id)
      if (!doc) return res.status(404).json({ message: 'Order not found.' })

      const current = normalizeAgriOrderStatus(doc.status)
      let nextStatus: AgriOrderStatus = current
      let statusChanged = false

      const body = req.body as Record<string, unknown>
      if (body.status !== undefined) {
        const requested = normalizeAgriOrderStatus(body.status)
        if (requested !== current) {
          const allowed = ADMIN_AGRI_NEXT_STATUSES[current]
          if (!allowed.includes(requested)) {
            return res.status(400).json({ message: `Cannot change status from ${current} to ${requested}.` })
          }
          statusChanged = true
          nextStatus = requested
          doc.status = requested

          const msg =
            typeof body.publicMessage === 'string' && body.publicMessage.trim()
              ? body.publicMessage.trim().slice(0, 2000)
              : defaultAgriStatusMessage(requested)
          doc.fulfillmentEvents = doc.fulfillmentEvents ?? []
          doc.fulfillmentEvents.push({ at: new Date(), status: requested, message: msg })
        }
      }

      if (body.estimatedDeliveryAt !== undefined) {
        if (body.estimatedDeliveryAt === null || body.estimatedDeliveryAt === '') {
          doc.set('estimatedDeliveryAt', null)
        } else {
          const d = new Date(String(body.estimatedDeliveryAt))
          if (!Number.isFinite(d.getTime())) return res.status(400).json({ message: 'Invalid estimated delivery date.' })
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
          kind: 'agri_order_status',
          title: 'Seeds & tools order update',
          body: `Order #${doc.orderCode} is now ${label}.`,
          link: '/profile?section=agri-orders',
        })
      }

      const fresh = await AgriOrderModel.findById(id).populate('userId', 'name email phone').lean()
      if (!fresh) return res.status(500).json({ message: 'Could not reload order.' })
      return res.json({ order: mapAdminOrder(fresh as Record<string, unknown>) })
    } catch {
      return res.status(500).json({ message: 'Could not update order.' })
    }
  })

  router.get('/agri-order-statuses', requireAdmin, (_req, res) => {
    return res.json({ statuses: [...AGRI_ORDER_STATUSES] })
  })

  router.get('/agri-stock', requireAdmin, async (_req, res) => {
    try {
      const products = await AgriCatalogProductModel.find({}).lean()
      const ids = (products as any[]).map((p) => String(p.productId ?? '')).filter(Boolean)
      const stockRows = ids.length ? await AgriStockModel.find({ productId: { $in: ids } }).lean() : []
      const byId = new Map((stockRows as any[]).map((r) => [String(r.productId ?? ''), Number(r.qtyUnits ?? 0)]))

      const mapped = (products as any[]).map((p) => ({
        productId: String(p.productId ?? ''),
        name: String(p.name ?? ''),
        categoryLabel: String(p.categoryLabel ?? ''),
        unitLabel: String(p.unitLabel ?? ''),
        pricePerUnit: Number(p.pricePerUnit ?? 0),
        qtyUnits: byId.get(String(p.productId ?? '')) ?? 0,
        active: Boolean(p.active),
        sellerManaged: catalogIsSellerManaged(p),
      }))

      mapped.sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
      return res.json({ products: mapped })
    } catch {
      return res.status(500).json({ message: 'Could not load agri stock.' })
    }
  })

  router.patch('/agri-stock/:productId', requireAdmin, async (req, res) => {
    try {
      const raw = req.params.productId
      const productId = decodeURIComponent(Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '')).trim()
      if (!productId) return res.status(400).json({ message: 'Invalid product id.' })

      const catalog = await AgriCatalogProductModel.findOne({ productId }).lean()
      if (!catalog) return res.status(404).json({ message: 'Product not found.' })
      if (catalogIsSellerManaged(catalog)) {
        return res.status(403).json({
          message: 'This product is seller-managed. Price and stock are updated by the seller.',
        })
      }

      const body = req.body as { qtyUnits?: unknown; pricePerUnit?: unknown }
      const q = body?.qtyUnits
      const priceRaw = body?.pricePerUnit

      const shouldUpdateQty = typeof q !== 'undefined'
      const shouldUpdatePrice = typeof priceRaw !== 'undefined'

      if (!shouldUpdateQty && !shouldUpdatePrice) {
        return res.status(400).json({ message: 'Nothing to update.' })
      }

      let qtyUnits: number | null = null
      if (shouldUpdateQty) {
        if (typeof q !== 'number' || !Number.isFinite(q) || q < 0 || q > 999999) {
          return res.status(400).json({ message: 'qtyUnits must be a number between 0 and 999999.' })
        }
        qtyUnits = Math.round(q * 100) / 100
      }

      let pricePerUnit: number | null = null
      if (shouldUpdatePrice) {
        if (typeof priceRaw !== 'number' || !Number.isFinite(priceRaw) || priceRaw < 0 || priceRaw > 999999) {
          return res.status(400).json({ message: 'pricePerUnit must be a number between 0 and 999999.' })
        }
        pricePerUnit = Math.round(priceRaw * 100) / 100
      }

      if (qtyUnits !== null) {
        await AgriStockModel.updateOne(
          { productId },
          {
            $set: {
              productId,
              qtyUnits,
            },
          },
          { upsert: true },
        )
      }

      if (pricePerUnit !== null) {
        await AgriCatalogProductModel.updateOne(
          { productId },
          {
            $set: {
              productId,
              pricePerUnit,
            },
          },
          { upsert: false },
        )
      }

      const [freshStock, freshCatalog] = await Promise.all([
        AgriStockModel.findOne({ productId }).lean(),
        AgriCatalogProductModel.findOne({ productId }).lean(),
      ])

      return res.json({
        product: {
          productId,
          qtyUnits: Number(freshStock?.qtyUnits ?? qtyUnits ?? 0),
          pricePerUnit: Number(freshCatalog?.pricePerUnit ?? pricePerUnit ?? 0),
        },
      })
    } catch {
      return res.status(500).json({ message: 'Could not update stock.' })
    }
  })

  router.get('/agri-products', requireAdmin, async (_req, res) => {
    try {
      const products = await AgriCatalogProductModel.find({}).sort({ category: 1, name: 1 }).lean()
      return res.json({
        products: (products as any[]).map((p) => ({
          productId: String(p.productId ?? ''),
          slug: String(p.slug ?? ''),
          name: String(p.name ?? ''),
          shortDescription: String(p.shortDescription ?? ''),
          category: p.category as AgriCatalogCategory,
          categoryLabel: String(p.categoryLabel ?? ''),
          unitLabel: String(p.unitLabel ?? ''),
          unitStep: Number(p.unitStep ?? 0),
          pricePerUnit: Number(p.pricePerUnit ?? 0),
          imageSrc: String(p.imageSrc ?? ''),
          specs: Array.isArray(p.specs) ? p.specs : [],
          highlights: Array.isArray(p.highlights) ? p.highlights : [],
          active: Boolean(p.active),
          sellerManaged: catalogIsSellerManaged(p),
        })),
      })
    } catch {
      return res.status(500).json({ message: 'Could not load agri products.' })
    }
  })

  router.post('/agri-products', requireAdmin, async (req, res) => {
    try {
      const body = req.body as Record<string, unknown>

      const name = typeof body.name === 'string' ? body.name.trim() : ''
      const shortDescription = typeof body.shortDescription === 'string' ? body.shortDescription.trim() : ''
      const categoryRaw = typeof body.category === 'string' ? body.category.trim() : ''
      const category: AgriCatalogCategory | null =
        categoryRaw === 'paddy-seeds' || categoryRaw === 'agri-tools' ? (categoryRaw as AgriCatalogCategory) : null
      const categoryLabel = category ? categoryLabelFor(category) : ''

      const slug = typeof body.slug === 'string' ? slugifyProductId(body.slug) : ''
      const productId =
        typeof body.productId === 'string' && body.productId.trim()
          ? slugifyProductId(body.productId)
          : slug

      const unitLabel = typeof body.unitLabel === 'string' ? body.unitLabel.trim() : ''
      const imageSrc = typeof body.imageSrc === 'string' ? body.imageSrc.trim() : ''

      const unitStepRaw = body.unitStep
      const unitStep = typeof unitStepRaw === 'number' ? unitStepRaw : parseFloat(String(unitStepRaw ?? '0'))
      const priceRaw = body.pricePerUnit
      const pricePerUnit = typeof priceRaw === 'number' ? priceRaw : parseFloat(String(priceRaw ?? '0'))

      const active = body.active === false ? false : true

      const specsRaw = Array.isArray(body.specs) ? body.specs : []
      const specs = specsRaw
        .map((s) => s as Record<string, unknown>)
        .filter((s) => typeof s.label === 'string' && typeof s.value === 'string')
        .map((s) => ({ label: s.label as string, value: s.value as string }))

      const highlightsRaw = Array.isArray(body.highlights) ? body.highlights : []
      const highlights = highlightsRaw.map((h) => String(h)).filter(Boolean)

      if (!productId || !slug || !name || !shortDescription || !category || !unitLabel) {
        return res.status(400).json({ message: 'Missing required product fields.' })
      }
      if (!Number.isFinite(unitStep) || unitStep <= 0) {
        return res.status(400).json({ message: 'unitStep must be a number > 0.' })
      }
      if (!Number.isFinite(pricePerUnit) || pricePerUnit < 0) {
        return res.status(400).json({ message: 'pricePerUnit must be >= 0.' })
      }

      const existingSlug = await AgriCatalogProductModel.findOne({ slug }).select('_id').lean()
      if (existingSlug) return res.status(409).json({ message: 'Slug already exists.' })

      const existingPid = await AgriCatalogProductModel.findOne({ productId }).select('_id').lean()
      if (existingPid) return res.status(409).json({ message: 'Product id already exists.' })

      const created = await AgriCatalogProductModel.create({
        productId,
        slug,
        name,
        shortDescription,
        category,
        categoryLabel,
        unitLabel,
        unitStep,
        pricePerUnit,
        imageSrc,
        specs,
        highlights,
        active,
      })

      const initialQtyRaw = body.initialQtyUnits
      if (typeof initialQtyRaw === 'number' && Number.isFinite(initialQtyRaw) && initialQtyRaw >= 0) {
        await AgriStockModel.updateOne(
          { productId },
          { $set: { productId, qtyUnits: Math.round(initialQtyRaw * 100) / 100 } },
          { upsert: true },
        )
      }

      invalidateAgriCatalogIdCache()
      return res.status(201).json({ product: created })
    } catch {
      return res.status(500).json({ message: 'Could not create agri product.' })
    }
  })

  router.put('/agri-products/:productId', requireAdmin, async (req, res) => {
    try {
      const raw = req.params.productId
      const productId = decodeURIComponent(Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '')).trim()
      if (!productId) return res.status(400).json({ message: 'Invalid product id.' })

      const doc = await AgriCatalogProductModel.findOne({ productId })
      if (!doc) return res.status(404).json({ message: 'Product not found.' })
      if (catalogIsSellerManaged(doc)) {
        return res.status(403).json({
          message: 'Seller-managed products cannot be edited here. The seller updates them from the seller dashboard.',
        })
      }

      const body = req.body as Record<string, unknown>

      if (typeof body.slug === 'string' && body.slug.trim()) {
        const nextSlug = slugifyProductId(body.slug)
        if (!nextSlug) return res.status(400).json({ message: 'Invalid slug.' })
        if (nextSlug !== doc.slug) {
          const existing = await AgriCatalogProductModel.findOne({ slug: nextSlug }).select('_id').lean()
          if (existing) return res.status(409).json({ message: 'Slug already exists.' })
          doc.slug = nextSlug
        }
      }
      if (typeof body.name === 'string' && body.name.trim()) doc.name = body.name.trim()
      if (typeof body.shortDescription === 'string') doc.shortDescription = body.shortDescription.trim()

      if (body.category === 'paddy-seeds' || body.category === 'agri-tools') {
        const category = body.category as AgriCatalogCategory
        doc.category = category
        doc.categoryLabel = categoryLabelFor(category)
      }

      if (typeof body.unitLabel === 'string' && body.unitLabel.trim()) doc.unitLabel = body.unitLabel.trim()
      if (typeof body.unitStep === 'number' && Number.isFinite(body.unitStep) && body.unitStep > 0) {
        doc.unitStep = body.unitStep
      }
      if (typeof body.pricePerUnit === 'number' && Number.isFinite(body.pricePerUnit) && body.pricePerUnit >= 0) {
        doc.pricePerUnit = body.pricePerUnit
      }
      if (typeof body.imageSrc === 'string') doc.imageSrc = body.imageSrc.trim()

      if (Array.isArray(body.specs)) {
        const specs = body.specs
          .map((s) => s as Record<string, unknown>)
          .filter((s) => typeof s.label === 'string' && typeof s.value === 'string')
          .map((s) => ({ label: s.label as string, value: s.value as string }))
        doc.specs = specs as any
      }

      if (Array.isArray(body.highlights)) {
        doc.highlights = body.highlights.map((h) => String(h)).filter(Boolean)
      }

      if (body.active === false || body.active === true) doc.active = body.active

      await doc.save()
      invalidateAgriCatalogIdCache()
      return res.json({ product: doc })
    } catch {
      return res.status(500).json({ message: 'Could not update agri product.' })
    }
  })

  router.patch('/agri-products/:productId/active', requireAdmin, async (req, res) => {
    try {
      const raw = req.params.productId
      const productId = decodeURIComponent(Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '')).trim()
      if (!productId) return res.status(400).json({ message: 'Invalid product id.' })

      const activeRaw = (req.body as { active?: unknown }).active
      if (activeRaw !== true && activeRaw !== false) return res.status(400).json({ message: 'active must be boolean.' })

      const doc = await AgriCatalogProductModel.findOneAndUpdate(
        { productId },
        { $set: { active: activeRaw } },
        { returnDocument: 'after' },
      ).lean()
      if (!doc) return res.status(404).json({ message: 'Product not found.' })
      invalidateAgriCatalogIdCache()
      return res.json({ product: doc })
    } catch {
      return res.status(500).json({ message: 'Could not update product.' })
    }
  })

  router.delete('/agri-products/:productId', requireAdmin, async (req, res) => {
    try {
      const raw = req.params.productId
      const productId = decodeURIComponent(Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '')).trim()
      if (!productId) return res.status(400).json({ message: 'Invalid product id.' })

      const deleted = await AgriCatalogProductModel.findOneAndDelete({ productId }).lean()
      if (!deleted) return res.status(404).json({ message: 'Product not found.' })

      await AgriStockModel.deleteOne({ productId })
      invalidateAgriCatalogIdCache()
      return res.json({ ok: true })
    } catch {
      return res.status(500).json({ message: 'Could not delete product.' })
    }
  })
}

