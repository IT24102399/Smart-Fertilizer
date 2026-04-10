import type { Router } from 'express'
import mongoose from 'mongoose'
import { randomBytes } from 'crypto'

import { requireAdmin } from '../middleware/requireAdmin'
import {
  buyerPriceFromSellerBase,
  categoryLabelFor,
  defaultAgriSellerCommissionPercent,
  slugifyProductId,
} from '../lib/agriSellerMarketplace'
import { AgriCatalogProductModel, type AgriCatalogCategory } from '../models/AgriCatalogProduct'
import { AgriSellerListingModel } from '../models/AgriSellerListing'
import { AgriStockModel } from '../models/AgriStock'
import { SellerModel } from '../models/Seller'
import { invalidateAgriCatalogIdCache } from '../services/agriOrderService'
import { notifySeller } from '../services/notificationHelpers'

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@govismart.lk').trim().toLowerCase()

type CatalogPricing = {
  commissionPercent: number | null
  buyerPricePerUnit: number | null
}

function mapListingRow(
  doc: Record<string, unknown>,
  seller?: { name?: string; email?: string } | null,
  catalogPricing?: CatalogPricing | null,
) {
  return {
    id: String(doc._id ?? ''),
    status: String(doc.status ?? ''),
    name: String(doc.name ?? ''),
    shortDescription: String(doc.shortDescription ?? ''),
    category: String(doc.category ?? ''),
    categoryLabel: String(doc.categoryLabel ?? ''),
    unitLabel: String(doc.unitLabel ?? ''),
    unitStep: Number(doc.unitStep ?? 0),
    imageSrc: String(doc.imageSrc ?? ''),
    specs: Array.isArray(doc.specs) ? doc.specs : [],
    highlights: Array.isArray(doc.highlights) ? doc.highlights.map((h) => String(h)) : [],
    sellerBasePricePerUnit: Number(doc.sellerBasePricePerUnit ?? 0),
    initialQtyUnits: Number(doc.initialQtyUnits ?? 0),
    rejectionReason: String(doc.rejectionReason ?? ''),
    approvedProductId: String(doc.approvedProductId ?? ''),
    reviewedAt: doc.reviewedAt ? new Date(doc.reviewedAt as string | Date).toISOString() : null,
    reviewedBy: String(doc.reviewedBy ?? ''),
    createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
    seller: seller
      ? { businessName: seller.name ?? '', email: seller.email ?? '' }
      : { businessName: '', email: '' },
    commissionPercent:
      catalogPricing?.commissionPercent != null && Number.isFinite(catalogPricing.commissionPercent)
        ? catalogPricing.commissionPercent
        : null,
    buyerPricePerUnit:
      catalogPricing?.buyerPricePerUnit != null && Number.isFinite(catalogPricing.buyerPricePerUnit)
        ? catalogPricing.buyerPricePerUnit
        : null,
  }
}

async function uniqueSellerProductIdAndSlug(sellerMongoId: string, name: string) {
  const base = slugifyProductId(name) || 'product'
  const idSuffix = sellerMongoId.replace(/[^a-f0-9]/gi, '').slice(-6) || 'seller'
  for (let i = 0; i < 12; i++) {
    const rand = randomBytes(2).toString('hex')
    const productId = slugifyProductId(`seller-${idSuffix}-${base}-${rand}`)
    const slug = productId
    if (!productId) continue
    const [pidTaken, slugTaken] = await Promise.all([
      AgriCatalogProductModel.findOne({ productId }).select('_id').lean(),
      AgriCatalogProductModel.findOne({ slug }).select('_id').lean(),
    ])
    if (!pidTaken && !slugTaken) return { productId, slug }
  }
  throw new Error('Could not allocate unique product id.')
}

export function attachAdminSellerAgriListingRoutes(router: Router) {
  router.get('/marketplace-settings', requireAdmin, (_req, res) => {
    return res.json({ defaultCommissionPercent: defaultAgriSellerCommissionPercent() })
  })

  router.get('/seller-agri-listings', requireAdmin, async (req, res) => {
    try {
      const statusQ = String(req.query.status ?? 'pending').trim().toLowerCase()
      const filter: Record<string, unknown> = {}
      if (statusQ === 'pending') filter.status = 'pending'
      else if (statusQ === 'approved') filter.status = 'approved'
      else if (statusQ === 'rejected') filter.status = 'rejected'
      else if (statusQ === 'history') filter.status = { $in: ['approved', 'rejected'] }
      // 'all' → no status filter

      const sort: Record<string, 1 | -1> =
        statusQ === 'history' || statusQ === 'approved' || statusQ === 'rejected'
          ? { reviewedAt: -1, createdAt: -1 }
          : { createdAt: -1 }

      const docs = await AgriSellerListingModel.find(filter).sort(sort).lean()
      const sellerIds = [...new Set(docs.map((d) => String((d as { sellerId?: unknown }).sellerId ?? '')))]
      const sellerOids = sellerIds
        .filter((sid) => mongoose.isValidObjectId(sid))
        .map((sid) => new mongoose.Types.ObjectId(sid))
      const sellers = await SellerModel.find({ _id: { $in: sellerOids } })
        .select('name email')
        .lean()
      const sellerMap = new Map(
        sellers.map((s) => [String(s._id), { name: String(s.name ?? ''), email: String(s.email ?? '') }]),
      )

      const approvedProductIds = [
        ...new Set(
          docs
            .filter((d) => String((d as { status?: unknown }).status ?? '') === 'approved')
            .map((d) => String((d as { approvedProductId?: unknown }).approvedProductId ?? '').trim())
            .filter(Boolean),
        ),
      ]

      const catalogByProductId = new Map<string, CatalogPricing>()
      if (approvedProductIds.length > 0) {
        const catDocs = await AgriCatalogProductModel.find({
          productId: { $in: approvedProductIds },
        })
          .select('productId marketplaceCommissionPercent pricePerUnit')
          .lean()
        for (const p of catDocs) {
          const rec = p as {
            productId?: string
            marketplaceCommissionPercent?: number | null
            pricePerUnit?: number
          }
          const pid = String(rec.productId ?? '')
          if (!pid) continue
          const c = rec.marketplaceCommissionPercent
          catalogByProductId.set(pid, {
            commissionPercent: c != null && Number.isFinite(Number(c)) ? Number(c) : null,
            buyerPricePerUnit: Number(rec.pricePerUnit ?? 0),
          })
        }
      }

      const listings = docs.map((d) => {
        const row = d as Record<string, unknown>
        const sid = String(row.sellerId ?? '')
        const status = String(row.status ?? '')
        const apid = String(row.approvedProductId ?? '').trim()
        const catalogPricing =
          status === 'approved' && apid ? catalogByProductId.get(apid) ?? null : null
        return mapListingRow(row, sellerMap.get(sid) ?? null, catalogPricing)
      })

      return res.json({ listings })
    } catch {
      return res.status(500).json({ message: 'Could not load seller listings.' })
    }
  })

  router.post('/seller-agri-listings/:id/approve', requireAdmin, async (req, res) => {
    const id = String(req.params.id ?? '').trim()
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid listing id.' })
    }

    const body = req.body as Record<string, unknown>
    const pctRaw = body.commissionPercent
    let commissionPercent = defaultAgriSellerCommissionPercent()
    if (pctRaw !== undefined && pctRaw !== null && pctRaw !== '') {
      const n = typeof pctRaw === 'number' ? pctRaw : parseFloat(String(pctRaw))
      if (!Number.isFinite(n) || n < 0) {
        return res.status(400).json({ message: 'commissionPercent must be a number >= 0.' })
      }
      commissionPercent = n
    }

    const session = await mongoose.startSession()
    try {
      session.startTransaction()
      const listing = await AgriSellerListingModel.findById(id).session(session)
      if (!listing) {
        await session.abortTransaction().catch(() => null)
        return res.status(404).json({ message: 'Listing not found.' })
      }
      if (listing.status !== 'pending') {
        await session.abortTransaction().catch(() => null)
        return res.status(400).json({ message: 'Only pending listings can be approved.' })
      }

      const sellerBase = Number(listing.sellerBasePricePerUnit)
      const pricePerUnit = buyerPriceFromSellerBase(sellerBase, commissionPercent)
      const category = listing.category as AgriCatalogCategory
      if (category !== 'paddy-seeds' && category !== 'agri-tools') {
        await session.abortTransaction().catch(() => null)
        return res.status(400).json({ message: 'Invalid listing category.' })
      }

      const sellerMongoId = String(listing.sellerId)
      const { productId, slug } = await uniqueSellerProductIdAndSlug(sellerMongoId, listing.name)

      await AgriCatalogProductModel.create(
        [
          {
            productId,
            slug,
            name: listing.name,
            shortDescription: listing.shortDescription,
            category,
            categoryLabel: categoryLabelFor(category),
            unitLabel: listing.unitLabel,
            unitStep: listing.unitStep,
            pricePerUnit,
            imageSrc: listing.imageSrc ?? '',
            specs: listing.specs ?? [],
            highlights: listing.highlights ?? [],
            active: true,
            sellerId: listing.sellerId,
            sellerListingId: listing._id,
            sellerBasePricePerUnit: sellerBase,
            marketplaceCommissionPercent: commissionPercent,
          },
        ],
        { session },
      )

      await AgriStockModel.updateOne(
        { productId },
        { $set: { productId, qtyUnits: Math.max(0, Math.round(Number(listing.initialQtyUnits) * 100) / 100) } },
        { upsert: true, session },
      )

      listing.status = 'approved'
      listing.approvedProductId = productId
      listing.rejectionReason = ''
      listing.reviewedAt = new Date()
      listing.reviewedBy = ADMIN_EMAIL
      await listing.save({ session })

      await session.commitTransaction()

      invalidateAgriCatalogIdCache()

      void notifySeller(sellerMongoId, {
        kind: 'listing_approved',
        title: 'Listing approved',
        body: `"${listing.name}" is now live in the store.`,
        link: '/seller/submissions',
      })

      return res.json({
        ok: true,
        productId,
        slug,
        pricePerUnit,
        commissionPercent,
        sellerBasePricePerUnit: sellerBase,
      })
    } catch {
      await session.abortTransaction().catch(() => null)
      return res.status(500).json({ message: 'Could not approve listing.' })
    } finally {
      session.endSession()
    }
  })

  router.post('/seller-agri-listings/:id/reject', requireAdmin, async (req, res) => {
    try {
      const id = String(req.params.id ?? '').trim()
      if (!mongoose.isValidObjectId(id)) {
        return res.status(400).json({ message: 'Invalid listing id.' })
      }

      const body = req.body as Record<string, unknown>
      const reason =
        typeof body.reason === 'string' ? body.reason.trim().slice(0, 2000) : ''

      const listing = await AgriSellerListingModel.findById(id)
      if (!listing) return res.status(404).json({ message: 'Listing not found.' })
      if (listing.status !== 'pending') {
        return res.status(400).json({ message: 'Only pending listings can be rejected.' })
      }

      listing.status = 'rejected'
      listing.rejectionReason = reason
      listing.reviewedAt = new Date()
      listing.reviewedBy = ADMIN_EMAIL
      await listing.save()

      void notifySeller(String(listing.sellerId), {
        kind: 'listing_rejected',
        title: 'Listing rejected',
        body: reason ? `Reason: ${reason}` : 'Open My submissions for details.',
        link: '/seller/submissions',
      })

      return res.json({ ok: true })
    } catch {
      return res.status(500).json({ message: 'Could not reject listing.' })
    }
  })
}
