import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import type { SignOptions } from 'jsonwebtoken'
import { Router } from 'express'
import mongoose from 'mongoose'

import {
  buyerPriceFromSellerBase,
  categoryLabelFor,
  defaultAgriSellerCommissionPercent,
} from '../lib/agriSellerMarketplace'
import { AgriCartModel } from '../models/AgriCart'
import { AgriCatalogProductModel } from '../models/AgriCatalogProduct'
import { AgriSellerListingModel } from '../models/AgriSellerListing'
import { AgriStockModel } from '../models/AgriStock'
import { SellerModel } from '../models/Seller'
import type { AgriCatalogCategory } from '../models/AgriCatalogProduct'
import { requireSeller } from '../middleware/requireSeller'
import { NotificationModel } from '../models/Notification'
import { invalidateAgriCatalogIdCache } from '../services/agriOrderService'
import { notifyAdmin } from '../services/notificationHelpers'

const COOKIE_NAME = process.env.SELLER_COOKIE_NAME || 'govismart_seller_auth'
const JWT_SECRET = process.env.JWT_SECRET || ''
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

function parseDurationToMs(value: string) {
  const match = value.trim().match(/^(\d+)([smhd])$/i)
  if (!match) return 7 * 24 * 60 * 60 * 1000
  const amount = Number(match[1])
  const unit = match[2].toLowerCase()
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  }
  return amount * (multipliers[unit] ?? multipliers.d)
}

function getCookieOptions() {
  const sameSite = (process.env.COOKIE_SAMESITE || 'lax').toLowerCase() as
    | 'lax'
    | 'strict'
    | 'none'
  const isProd = process.env.NODE_ENV === 'production'
  const maxAgeMs = parseDurationToMs(JWT_EXPIRES_IN)

  return {
    httpOnly: true,
    sameSite,
    secure: isProd,
    maxAge: maxAgeMs,
    path: '/',
  } as const
}

function signSellerToken(sellerId: string) {
  if (!JWT_SECRET) return ''
  const options: SignOptions = { expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  return jwt.sign({ role: 'seller', sub: sellerId }, JWT_SECRET, options)
}

export const sellerRouter = Router()

sellerRouter.get('/registration-number-exists', async (req, res) => {
  try {
    const raw = req.query.registrationNumber
    if (typeof raw !== 'string') {
      return res.status(400).json({ message: 'registrationNumber is required.' })
    }

    const trimmed = raw.trim()
    if (!trimmed) {
      return res.status(400).json({ message: 'registrationNumber is required.' })
    }

    const existing = await SellerModel.exists({ registrationNumber: trimmed })
    return res.json({ exists: Boolean(existing) })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

sellerRouter.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      registrationNumber,
      storeType,
      onlineStore,
      contactName,
      website,
      addressLine1,
      city,
      region,
      postalCode,
      country,
      taxNumber,
      password,
      confirmPassword,
    } = req.body as Record<string, unknown>

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof phone !== 'string' ||
      typeof registrationNumber !== 'string' ||
      typeof storeType !== 'string' ||
      typeof onlineStore !== 'string' ||
      typeof contactName !== 'string' ||
      typeof addressLine1 !== 'string' ||
      typeof city !== 'string' ||
      typeof region !== 'string' ||
      typeof postalCode !== 'string' ||
      typeof country !== 'string' ||
      typeof taxNumber !== 'string' ||
      typeof password !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      return res
        .status(400)
        .json({
          message:
            'Required fields are missing. Please complete business, contact, address, tax, and password details.',
        })
    }

    const emailNorm = email.trim().toLowerCase()
    const phoneTrim = phone.trim()
    const nameTrim = name.trim()
    const registrationNumberTrim = registrationNumber.trim()
    const storeTypeTrim = storeType.trim()
    const onlineStoreTrim = onlineStore.trim()
    const contactNameTrim = contactName.trim()
    const websiteTrim = typeof website === 'string' ? website.trim() : ''
    const addressLine1Trim = addressLine1.trim()
    const cityTrim = city.trim()
    const regionTrim = region.trim()
    const postalCodeTrim = postalCode.trim()
    const countryTrim = country.trim()
    const taxNumberTrim = taxNumber.trim()

    if (!nameTrim || !emailNorm || !phoneTrim) {
      return res.status(400).json({ message: 'Business name, email, and phone are required.' })
    }

    const phoneNorm = phoneTrim.replace(/[^\d+]/g, '').trim()
    const phoneDigits = phoneNorm.replace(/\D/g, '')
    if (!phoneNorm || phoneDigits.length !== 10) {
      return res.status(400).json({ message: 'Enter a valid 10-digit phone number.' })
    }

    if (
      !registrationNumberTrim ||
      !storeTypeTrim ||
      !onlineStoreTrim ||
      !contactNameTrim ||
      !addressLine1Trim ||
      !cityTrim ||
      !regionTrim ||
      !postalCodeTrim ||
      !countryTrim ||
      !taxNumberTrim
    ) {
      return res.status(400).json({
        message: 'All required business/contact/address/tax fields must be filled.',
      })
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' })
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' })
    }

    const existing = await SellerModel.findOne({ email: emailNorm }).select('_id').lean()
    if (existing) return res.status(409).json({ message: 'Email already registered.' })

    // Prevent duplicate seller registrations by the same business registration number.
    // We treat the registration number "exactly as entered" (except for `.trim()`).
    const existingReg = await SellerModel.findOne({
      registrationNumber: registrationNumberTrim,
    })
      .select('_id')
      .lean()
    if (existingReg) return res.status(409).json({ message: 'Registration ID already registered.' })

    const passwordHash = await bcrypt.hash(password, 10)
    const seller = await SellerModel.create({
      name: nameTrim,
      email: emailNorm,
      phone: phoneTrim,
      registrationNumber: registrationNumberTrim,
      storeType: storeTypeTrim,
      onlineStore: onlineStoreTrim,
      contactName: contactNameTrim,
      website: websiteTrim || undefined,
      addressLine1: addressLine1Trim,
      city: cityTrim,
      region: regionTrim,
      postalCode: postalCodeTrim,
      country: countryTrim,
      taxNumber: taxNumberTrim,
      passwordHash,
      status: 'approved',
    })

    const token = signSellerToken(String(seller._id))
    if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })

    res.cookie(COOKIE_NAME, token, getCookieOptions())
    return res.status(201).json({
      seller: {
        id: String(seller._id),
        name: seller.contactName,
        businessName: seller.name,
        email: seller.email,
        phone: seller.phone,
        status: seller.status,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

sellerRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body as Record<string, unknown>
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' })
    }

    const emailNorm = email.trim().toLowerCase()
    if (!emailNorm) return res.status(400).json({ message: 'Email is required.' })

    const seller = await SellerModel.findOne({ email: emailNorm })
    if (!seller) return res.status(401).json({ message: 'Invalid credentials.' })

    const ok = await bcrypt.compare(password, seller.passwordHash)
    if (!ok) return res.status(401).json({ message: 'Invalid credentials.' })

    const token = signSellerToken(String(seller._id))
    if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })

    res.cookie(COOKIE_NAME, token, getCookieOptions())

    return res.json({
      seller: {
        id: String(seller._id),
        name: seller.contactName,
        businessName: seller.name,
        email: seller.email,
        phone: seller.phone,
        status: seller.status,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

sellerRouter.post('/logout', async (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' })
  return res.json({ ok: true })
})

sellerRouter.get('/me', requireSeller, async (_req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const sellerDoc = await SellerModel.findById(sellerId)
      .select('name contactName email phone status')
      .lean()
    if (!sellerDoc) return res.status(401).json({ message: 'Unauthorized.' })

    const seller = sellerDoc as {
      _id?: unknown
      name: string
      contactName: string
      email: string
      phone: string
      status: 'pending' | 'approved' | 'rejected'
    }

    return res.json({
      seller: {
        id: String(seller._id ?? sellerId),
        name: seller.contactName,
        businessName: seller.name,
        email: seller.email,
        phone: seller.phone,
        status: seller.status,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

type ParsedListingFields = {
  name: string
  shortDescription: string
  category: AgriCatalogCategory
  unitLabel: string
  unitStep: number
  imageSrc: string
  specs: { label: string; value: string }[]
  highlights: string[]
  sellerBasePricePerUnit: number
  initialQtyUnits: number
}

function parseListingFields(body: Record<string, unknown>): { ok: true; data: ParsedListingFields } | { ok: false; message: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const shortDescription =
    typeof body.shortDescription === 'string' ? body.shortDescription.trim() : ''
  const categoryRaw = typeof body.category === 'string' ? body.category.trim() : ''
  const category: AgriCatalogCategory | null =
    categoryRaw === 'paddy-seeds' || categoryRaw === 'agri-tools' ? categoryRaw : null
  const unitLabel = typeof body.unitLabel === 'string' ? body.unitLabel.trim() : ''
  const imageSrc = typeof body.imageSrc === 'string' ? body.imageSrc.trim() : ''

  const unitStepRaw = body.unitStep
  const unitStep = typeof unitStepRaw === 'number' ? unitStepRaw : parseFloat(String(unitStepRaw ?? '0'))
  const baseRaw = body.sellerBasePricePerUnit
  const sellerBasePricePerUnit =
    typeof baseRaw === 'number' ? baseRaw : parseFloat(String(baseRaw ?? '0'))
  const qtyRaw = body.initialQtyUnits
  const initialQtyUnits =
    typeof qtyRaw === 'number' ? qtyRaw : parseFloat(String(qtyRaw ?? '0'))

  const specsRaw = Array.isArray(body.specs) ? body.specs : []
  const specs = specsRaw
    .map((s) => s as Record<string, unknown>)
    .filter((s) => typeof s.label === 'string' && typeof s.value === 'string')
    .map((s) => ({ label: s.label as string, value: s.value as string }))

  const highlightsRaw = Array.isArray(body.highlights) ? body.highlights : []
  const highlights = highlightsRaw.map((h) => String(h)).filter(Boolean)

  if (!name || !shortDescription || !category || !unitLabel) {
    return { ok: false, message: 'Missing required product fields.' }
  }
  if (!Number.isFinite(unitStep) || unitStep <= 0) {
    return { ok: false, message: 'unitStep must be a number > 0.' }
  }
  if (!Number.isFinite(sellerBasePricePerUnit) || sellerBasePricePerUnit < 0) {
    return { ok: false, message: 'sellerBasePricePerUnit must be >= 0.' }
  }
  if (!Number.isFinite(initialQtyUnits) || initialQtyUnits < 0) {
    return { ok: false, message: 'initialQtyUnits must be >= 0.' }
  }

  return {
    ok: true,
    data: {
      name,
      shortDescription,
      category,
      unitLabel,
      unitStep,
      imageSrc,
      specs,
      highlights,
      sellerBasePricePerUnit: Math.round(sellerBasePricePerUnit * 100) / 100,
      initialQtyUnits: Math.round(initialQtyUnits * 100) / 100,
    },
  }
}

function mapListingToJson(doc: Record<string, unknown>) {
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
    createdAt: doc.createdAt ? new Date(doc.createdAt as string | Date).toISOString() : '',
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt as string | Date).toISOString() : '',
  }
}

async function enrichListingRow(base: ReturnType<typeof mapListingToJson>) {
  if (base.status === 'approved' && base.approvedProductId) {
    const [cat, st] = await Promise.all([
      AgriCatalogProductModel.findOne({ productId: base.approvedProductId })
        .select('active pricePerUnit marketplaceCommissionPercent')
        .lean(),
      AgriStockModel.findOne({ productId: base.approvedProductId }).select('qtyUnits').lean(),
    ])
    const c = cat as { active?: boolean; pricePerUnit?: number; marketplaceCommissionPercent?: number } | null
    const pct =
      typeof c?.marketplaceCommissionPercent === 'number' && Number.isFinite(c.marketplaceCommissionPercent)
        ? c.marketplaceCommissionPercent
        : null
    const finalPrice =
      typeof c?.pricePerUnit === 'number' && Number.isFinite(c.pricePerUnit) ? c.pricePerUnit : null
    return {
      ...base,
      catalogActive: Boolean(c?.active ?? true),
      stockQty: Number(st?.qtyUnits ?? 0),
      commissionPercent: pct,
      finalPricePerUnit: finalPrice,
    }
  }
  return {
    ...base,
    catalogActive: true,
    stockQty: base.initialQtyUnits,
    commissionPercent: null,
    finalPricePerUnit: null,
  }
}

sellerRouter.get('/agri-listings', requireSeller, async (_req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const docs = await AgriSellerListingModel.find({
      sellerId: new mongoose.Types.ObjectId(sellerId),
    })
      .sort({ createdAt: -1 })
      .lean()

    const bases = docs.map((d) => mapListingToJson(d as Record<string, unknown>))
    const listings = await Promise.all(bases.map((b) => enrichListingRow(b)))
    return res.json({ listings })
  } catch {
    return res.status(500).json({ message: 'Could not load listings.' })
  }
})

sellerRouter.post('/agri-listings', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const parsed = parseListingFields(req.body as Record<string, unknown>)
    if (!parsed.ok) return res.status(400).json({ message: parsed.message })
    const d = parsed.data

    const created = await AgriSellerListingModel.create({
      sellerId: new mongoose.Types.ObjectId(sellerId),
      status: 'pending',
      name: d.name,
      shortDescription: d.shortDescription,
      category: d.category,
      categoryLabel: categoryLabelFor(d.category),
      unitLabel: d.unitLabel,
      unitStep: d.unitStep,
      imageSrc: d.imageSrc,
      specs: d.specs,
      highlights: d.highlights,
      sellerBasePricePerUnit: d.sellerBasePricePerUnit,
      initialQtyUnits: d.initialQtyUnits,
    })

    const lean = created.toObject() as Record<string, unknown>
    const listing = await enrichListingRow(mapListingToJson(lean))

    void notifyAdmin({
      kind: 'seller_listing_submitted',
      title: 'New seller listing',
      body: `Submitted for review: "${d.name}".`,
      link: '/admin/sellers/product-approvals',
    })

    return res.status(201).json({ listing })
  } catch {
    return res.status(500).json({ message: 'Could not create listing.' })
  }
})

sellerRouter.patch('/agri-listings/:id/active', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const id = String(req.params.id ?? '').trim()
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid listing id.' })

    const activeRaw = (req.body as { active?: unknown }).active
    if (activeRaw !== true && activeRaw !== false) {
      return res.status(400).json({ message: 'active must be a boolean.' })
    }

    const listing = await AgriSellerListingModel.findById(id)
    if (!listing || String(listing.sellerId) !== sellerId) {
      return res.status(404).json({ message: 'Listing not found.' })
    }
    if (listing.status !== 'approved' || !listing.approvedProductId) {
      return res.status(400).json({ message: 'Only approved listings with a live product can be hidden or shown.' })
    }

    const cat = await AgriCatalogProductModel.findOne({ productId: listing.approvedProductId })
    if (!cat || !cat.sellerId || String(cat.sellerId) !== sellerId) {
      return res.status(404).json({ message: 'Product not found.' })
    }

    cat.active = activeRaw
    await cat.save()
    invalidateAgriCatalogIdCache()

    const lean = listing.toObject() as Record<string, unknown>
    const row = await enrichListingRow(mapListingToJson(lean))
    return res.json({ listing: row })
  } catch {
    return res.status(500).json({ message: 'Could not update visibility.' })
  }
})

sellerRouter.patch('/agri-listings/:id', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const id = String(req.params.id ?? '').trim()
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid listing id.' })

    const parsed = parseListingFields(req.body as Record<string, unknown>)
    if (!parsed.ok) return res.status(400).json({ message: parsed.message })
    const d = parsed.data

    const listing = await AgriSellerListingModel.findById(id)
    if (!listing || String(listing.sellerId) !== sellerId) {
      return res.status(404).json({ message: 'Listing not found.' })
    }

    const wasRejected = listing.status === 'rejected'

    listing.name = d.name
    listing.shortDescription = d.shortDescription
    listing.category = d.category
    listing.categoryLabel = categoryLabelFor(d.category)
    listing.unitLabel = d.unitLabel
    listing.unitStep = d.unitStep
    listing.imageSrc = d.imageSrc
    listing.specs = d.specs as typeof listing.specs
    listing.highlights = d.highlights
    listing.sellerBasePricePerUnit = d.sellerBasePricePerUnit
    listing.initialQtyUnits = d.initialQtyUnits

    if (listing.status === 'rejected') {
      listing.status = 'pending'
      listing.rejectionReason = ''
      listing.reviewedAt = null
      listing.reviewedBy = ''
    }

    if (listing.status === 'approved' && listing.approvedProductId) {
      const cat = await AgriCatalogProductModel.findOne({ productId: listing.approvedProductId })
      if (!cat || !cat.sellerId || String(cat.sellerId) !== sellerId) {
        return res.status(404).json({ message: 'Live product not found.' })
      }

      const pct =
        typeof cat.marketplaceCommissionPercent === 'number' && Number.isFinite(cat.marketplaceCommissionPercent)
          ? cat.marketplaceCommissionPercent
          : defaultAgriSellerCommissionPercent()
      const pricePerUnit = buyerPriceFromSellerBase(d.sellerBasePricePerUnit, pct)

      cat.name = d.name
      cat.shortDescription = d.shortDescription
      cat.category = d.category
      cat.categoryLabel = categoryLabelFor(d.category)
      cat.unitLabel = d.unitLabel
      cat.unitStep = d.unitStep
      cat.imageSrc = d.imageSrc
      cat.specs = d.specs as typeof cat.specs
      cat.highlights = d.highlights
      cat.pricePerUnit = pricePerUnit
      cat.sellerBasePricePerUnit = d.sellerBasePricePerUnit
      await cat.save()

      await AgriStockModel.updateOne(
        { productId: listing.approvedProductId },
        { $set: { qtyUnits: d.initialQtyUnits } },
        { upsert: true },
      )
      invalidateAgriCatalogIdCache()
    }

    await listing.save()

    if (wasRejected && listing.status === 'pending') {
      void notifyAdmin({
        kind: 'seller_listing_resubmitted',
        title: 'Listing resubmitted',
        body: `A seller resubmitted "${listing.name}" for review.`,
        link: '/admin/sellers/product-approvals',
      })
    }

    const lean = listing.toObject() as Record<string, unknown>
    const row = await enrichListingRow(mapListingToJson(lean))
    return res.json({ listing: row })
  } catch {
    return res.status(500).json({ message: 'Could not update listing.' })
  }
})

sellerRouter.delete('/agri-listings/:id', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const id = String(req.params.id ?? '').trim()
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ message: 'Invalid listing id.' })

    const listing = await AgriSellerListingModel.findById(id)
    if (!listing || String(listing.sellerId) !== sellerId) {
      return res.status(404).json({ message: 'Listing not found.' })
    }

    const productId = listing.approvedProductId?.trim() || ''

    if (listing.status === 'approved' && productId) {
      const cat = await AgriCatalogProductModel.findOne({ productId })
      if (cat && cat.sellerId && String(cat.sellerId) === sellerId) {
        await AgriCatalogProductModel.deleteOne({ productId })
        await AgriStockModel.deleteOne({ productId })
        await AgriCartModel.updateMany({}, { $pull: { items: { productId } } })
        invalidateAgriCatalogIdCache()
      }
    }

    await AgriSellerListingModel.deleteOne({ _id: listing._id })
    return res.json({ ok: true })
  } catch {
    return res.status(500).json({ message: 'Could not delete listing.' })
  }
})

function mapSellerNotificationRow(r: {
  _id: unknown
  kind: string
  title: string
  body: string
  link?: string
  readAt?: Date | null
  createdAt?: Date
}) {
  return {
    id: String(r._id),
    kind: r.kind,
    title: r.title,
    body: r.body,
    link: r.link ?? '',
    read: Boolean(r.readAt),
    readAt: r.readAt ? new Date(r.readAt).toISOString() : null,
    createdAt: r.createdAt ? new Date(r.createdAt).toISOString() : new Date().toISOString(),
  }
}

sellerRouter.get('/notifications', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const limitRaw = Number(req.query.limit)
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 30
    const unreadOnly = req.query.unread === '1' || req.query.unread === 'true'

    const filter: Record<string, unknown> = { audience: 'seller', sellerId }
    if (unreadOnly) filter.readAt = null

    const rows = await NotificationModel.find(filter).sort({ createdAt: -1 }).limit(limit).lean()
    return res.json({ notifications: rows.map((r) => mapSellerNotificationRow(r)) })
  } catch {
    return res.status(500).json({ message: 'Could not load notifications.' })
  }
})

sellerRouter.get('/notifications/unread-count', requireSeller, async (_req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const count = await NotificationModel.countDocuments({
      audience: 'seller',
      sellerId,
      readAt: null,
    })
    return res.json({ count })
  } catch {
    return res.status(500).json({ message: 'Could not load count.' })
  }
})

sellerRouter.post('/notifications/read-all', requireSeller, async (_req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const now = new Date()
    await NotificationModel.updateMany(
      { audience: 'seller', sellerId, readAt: null },
      { $set: { readAt: now } },
    )
    return res.json({ ok: true })
  } catch {
    return res.status(500).json({ message: 'Could not update notifications.' })
  }
})

sellerRouter.patch('/notifications/:id/read', requireSeller, async (req, res) => {
  try {
    const sellerId = res.locals.seller?.sub as string | undefined
    if (!sellerId) return res.status(401).json({ message: 'Unauthorized.' })

    const id = String(req.params.id ?? '').trim()
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid notification id.' })
    }

    const doc = await NotificationModel.findOneAndUpdate(
      { _id: id, audience: 'seller', sellerId, readAt: null },
      { $set: { readAt: new Date() } },
      { new: true },
    ).lean()

    if (!doc) return res.status(404).json({ message: 'Notification not found.' })
    return res.json({ notification: mapSellerNotificationRow(doc) })
  } catch {
    return res.status(500).json({ message: 'Could not update notification.' })
  }
})

