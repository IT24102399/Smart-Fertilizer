import { Router } from 'express'
import mongoose from 'mongoose'

import { optionalUser } from '../middleware/optionalUser'
import { requireUser } from '../middleware/requireUser'
import { AgriCartModel } from '../models/AgriCart'
import { AgriOrderModel } from '../models/AgriOrder'
import { AgriCatalogProductModel } from '../models/AgriCatalogProduct'
import { AgriStockModel } from '../models/AgriStock'
import { normalizeAgriOrderStatus } from '../constants/agriOrderStatus'
import {
  formatAgriOrderHttpResponse,
  InsufficientStockError,
  listAgriStockWithCatalog,
  placeAgriOrderFromBody,
  sanitizeOrderItems,
  mergeAgriLineQty,
  clearAgriCartForUser,
} from '../services/agriOrderService'
import { notifyAdmin, notifySeller } from '../services/notificationHelpers'

export const agriRouter = Router()

type PublicAgriProduct = {
  id: string
  slug: string
  name: string
  shortDescription: string
  category: 'paddy-seeds' | 'agri-tools'
  categoryLabel: string
  unitLabel: string
  unitStep: number
  pricePerUnit: number
  imageSrc: string
  specs: { label: string; value: string }[]
  highlights: string[]
}

function mapAgriCatalogProductToPublic(p: Record<string, unknown>): PublicAgriProduct {
  return {
    id: String(p.productId ?? ''),
    slug: String(p.slug ?? ''),
    name: String(p.name ?? ''),
    shortDescription: String(p.shortDescription ?? ''),
    category: (String(p.category ?? 'paddy-seeds') as 'paddy-seeds' | 'agri-tools') ?? 'paddy-seeds',
    categoryLabel: String(p.categoryLabel ?? ''),
    unitLabel: String(p.unitLabel ?? ''),
    unitStep: typeof p.unitStep === 'number' ? p.unitStep : Number(p.unitStep ?? 0),
    pricePerUnit: typeof p.pricePerUnit === 'number' ? p.pricePerUnit : Number(p.pricePerUnit ?? 0),
    imageSrc: String(p.imageSrc ?? ''),
    specs: Array.isArray(p.specs)
      ? p.specs
          .map((s) => s as Record<string, unknown>)
          .filter((s) => typeof s.label === 'string' && typeof s.value === 'string')
          .map((s) => ({ label: s.label as string, value: s.value as string }))
      : [],
    highlights: Array.isArray(p.highlights) ? p.highlights.map((h) => String(h)) : [],
  }
}

/**
 * Global inventory for each agri product (seed bags / tool kits).
 */
agriRouter.get('/stock', requireUser, async (_req, res) => {
  try {
    const products = await listAgriStockWithCatalog()
    return res.json({ products })
  } catch {
    return res.status(500).json({ message: 'Could not load agri stock.' })
  }
})

/**
 * Public product catalog (Seeds + Agri Tools).
 */
agriRouter.get('/products', async (_req, res) => {
  try {
    const products = await AgriCatalogProductModel.find({ active: true })
      .sort({ category: 1, name: 1 })
      .lean()

    return res.json({
      products: (products as Record<string, unknown>[]).map(mapAgriCatalogProductToPublic),
    })
  } catch {
    return res.status(500).json({ message: 'Could not load agri products.' })
  }
})

agriRouter.get('/products/:slug', async (req, res) => {
  try {
    const slug = String(req.params.slug ?? '').trim()
    if (!slug) return res.status(400).json({ message: 'Invalid slug.' })

    const p = await AgriCatalogProductModel.findOne({ slug, active: true }).lean()
    if (!p) return res.status(404).json({ message: 'Product not found.' })

    return res.json({ product: mapAgriCatalogProductToPublic(p as Record<string, unknown>) })
  } catch {
    return res.status(500).json({ message: 'Could not load product.' })
  }
})

/**
 * Cart is stored per logged-in user.
 */
agriRouter.get('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    const cart = await AgriCartModel.findOne({ userId }).select('items').lean()
    return res.json({ items: cart?.items ?? [] })
  } catch {
    return res.status(500).json({ message: 'Could not load cart.' })
  }
})

agriRouter.put('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    const items = mergeAgriLineQty(await sanitizeOrderItems(req.body?.items))
    await AgriCartModel.findOneAndUpdate({ userId }, { $set: { items, userId } }, { upsert: true, returnDocument: 'after' })
    const doc = await AgriCartModel.findOne({ userId }).lean()
    return res.json({ items: doc?.items ?? [] })
  } catch {
    return res.status(500).json({ message: 'Could not save cart.' })
  }
})

agriRouter.delete('/cart', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    const userId = new mongoose.Types.ObjectId(sub)
    await AgriCartModel.findOneAndUpdate({ userId }, { $set: { items: [] } })
    return res.status(204).end()
  } catch {
    return res.status(500).json({ message: 'Could not clear cart.' })
  }
})

agriRouter.post('/orders', optionalUser, async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>
    const userSub = res.locals.user?.sub
    const userId =
      userSub && mongoose.isValidObjectId(userSub) ? new mongoose.Types.ObjectId(userSub) : undefined

    const { doc, orderLines } = await placeAgriOrderFromBody(body, userId)

    if (userId) {
      await clearAgriCartForUser(userId)
    }

    const orderCode = String(doc.orderCode ?? '')
    const summary = orderLines.map((l) => `${l.productName} × ${l.qtyUnits}`).join('; ')
    void notifyAdmin({
      kind: 'agri_order_placed',
      title: 'New Seeds & Tools order',
      body: summary ? `${orderCode}: ${summary}` : orderCode,
      link: '/admin/agri-products',
    })

    const productIds = [...new Set(orderLines.map((l) => l.productId))]
    if (productIds.length > 0) {
      const catRows = await AgriCatalogProductModel.find({ productId: { $in: productIds } })
        .select('productId sellerId')
        .lean()
      const sellerByProduct = new Map<string, string>()
      for (const row of catRows as { productId?: string; sellerId?: unknown }[]) {
        const pid = String(row.productId ?? '').trim()
        const sid = row.sellerId
        if (pid && sid && mongoose.isValidObjectId(sid)) {
          sellerByProduct.set(pid, String(sid))
        }
      }
      const perSeller = new Map<string, string[]>()
      for (const line of orderLines) {
        const sid = sellerByProduct.get(line.productId)
        if (!sid) continue
        const part = `${line.productName} × ${line.qtyUnits} ${line.unitLabel}`.trim()
        const arr = perSeller.get(sid) ?? []
        arr.push(part)
        perSeller.set(sid, arr)
      }
      for (const [sid, parts] of perSeller) {
        const bodyText = `Order ${orderCode}: ${parts.join('; ')}`.slice(0, 500)
        void notifySeller(sid, {
          kind: 'agri_order_placed',
          title: 'New customer order',
          body: bodyText,
          link: '/seller/dashboard',
        })
      }
    }

    return res.status(201).json({
      order: formatAgriOrderHttpResponse(doc, orderLines),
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
    console.error('Agri order error', err)
    return res.status(500).json({ message: 'Could not place order.' })
  }
})

// Placeholder for future tracking/admin endpoints.
agriRouter.get('/orders/me', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    if (!sub || !mongoose.isValidObjectId(sub)) return res.status(401).json({ message: 'Unauthorized.' })
    const userId = new mongoose.Types.ObjectId(sub)
    const orders = await AgriOrderModel.find({ userId }).sort({ createdAt: -1 }).limit(50).lean()
    return res.json({ orders })
  } catch {
    return res.status(500).json({ message: 'Could not load orders.' })
  }
})

/**
 * Customer self-service cancel: only allowed while status is confirmed (before out_for_delivery).
 */
agriRouter.post('/orders/cancel-by-code/:orderCode', requireUser, async (req, res) => {
  try {
    const sub = res.locals.user!.sub
    if (!sub || !mongoose.isValidObjectId(sub)) {
      return res.status(401).json({ message: 'Unauthorized.' })
    }

    const code = String(req.params.orderCode ?? '').trim()
    if (!code) return res.status(400).json({ message: 'Order code required.' })

    const doc = await AgriOrderModel.findOne({ orderCode: code })
    if (!doc?.userId || String(doc.userId) !== sub) {
      return res.status(404).json({ message: 'Order not found.' })
    }

    const current = normalizeAgriOrderStatus(doc.status)
    if (current !== 'confirmed') {
      return res.status(403).json({
        message:
          'This order can no longer be cancelled online. It may already be out for delivery or delivered. Please contact support if you need help.',
      })
    }

    // Mark cancelled and restore reserved stock.
    doc.status = 'cancelled'
    doc.fulfillmentEvents = doc.fulfillmentEvents ?? []
    doc.fulfillmentEvents.push({
      at: new Date(),
      status: 'cancelled',
      message: 'Order cancelled by customer.',
    })

    const lines = Array.isArray(doc.lines) ? doc.lines : []
    for (const l of lines) {
      if (!l?.productId || typeof l.qtyUnits !== 'number' || !Number.isFinite(l.qtyUnits) || l.qtyUnits <= 0) continue
      await AgriStockModel.updateOne(
        { productId: l.productId },
        { $inc: { qtyUnits: l.qtyUnits } },
        { upsert: true },
      )
    }

    await doc.save()
    return res.json({ message: 'Order cancelled by customer.' })
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('Agri order cancel failed', err)
    return res.status(500).json({ message: 'Could not cancel order.' })
  }
})

