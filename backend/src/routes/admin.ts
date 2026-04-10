import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import type { SignOptions } from 'jsonwebtoken'
import { Router } from 'express'

import { requireAdmin } from '../middleware/requireAdmin'
import { UserModel } from '../models/User'
import { SellerModel } from '../models/Seller'
import { attachAdminEngagementRoutes } from './adminEngagement'
import { attachConsultationManagementRoutes } from './adminConsultations'
import { attachAdminFertilizerRoutes } from './adminFertilizerOrders'
import { attachMachineryAdminRoutes } from './adminMachinery'
import { attachAdminAgriRoutes } from './adminAgri'
import { attachAdminSellerAgriListingRoutes } from './adminSellerAgriListings'
import { attachAdminNotificationRoutes } from './adminNotifications'

const JWT_SECRET = process.env.JWT_SECRET || ''
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'
const ADMIN_COOKIE_NAME = process.env.ADMIN_COOKIE_NAME || 'govismart_admin'

/** Hardcoded admin (override with ADMIN_EMAIL / ADMIN_PASSWORD in .env). */
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@govismart.lk').trim().toLowerCase()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'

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

function getAdminCookieOptions() {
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

function signAdminToken() {
  if (!JWT_SECRET) return ''
  const options: SignOptions = { expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  return jwt.sign({ role: 'admin', sub: 'admin' }, JWT_SECRET, options)
}

export const adminRouter = Router()

adminRouter.post('/login', (req, res) => {
  const { email, password } = req.body as Record<string, unknown>
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ message: 'Email and password are required.' })
  }
  const emailNorm = email.trim().toLowerCase()
  if (emailNorm !== ADMIN_EMAIL || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ message: 'Invalid credentials.' })
  }

  const token = signAdminToken()
  if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })

  res.cookie(ADMIN_COOKIE_NAME, token, getAdminCookieOptions())
  return res.json({ admin: { email: ADMIN_EMAIL } })
})

adminRouter.post('/logout', (_req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, { path: '/' })
  return res.json({ ok: true })
})

adminRouter.get('/me', (req, res) => {
  if (!JWT_SECRET) return res.status(401).json({ message: 'Unauthorized.' })
  const token = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined
  if (!token) return res.status(401).json({ message: 'Unauthorized.' })
  try {
    const p = jwt.verify(token, JWT_SECRET) as { role?: string; sub?: string }
    if (p.role !== 'admin') return res.status(401).json({ message: 'Unauthorized.' })
    return res.json({ admin: { email: ADMIN_EMAIL } })
  } catch {
    return res.status(401).json({ message: 'Unauthorized.' })
  }
})

adminRouter.get('/users', requireAdmin, async (_req, res) => {
  try {
    const users = await UserModel.find()
      .sort({ createdAt: -1 })
      .select('name email phone createdAt updatedAt')
      .lean()

    return res.json({
      users: users.map((u) => ({
        id: String(u._id),
        name: u.name,
        email: u.email,
        phone: u.phone,
        createdAt: u.createdAt,
        updatedAt: u.updatedAt,
      })),
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.get('/users-stats', requireAdmin, async (_req, res) => {
  try {
    const totalUsers = await UserModel.countDocuments()
    return res.json({ totalUsers })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.delete('/users/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    const deleted = await UserModel.findByIdAndDelete(id)
    if (!deleted) return res.status(404).json({ message: 'User not found.' })
    return res.json({ ok: true })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.post('/users', requireAdmin, async (req, res) => {
  try {
    const { name, email, phone, password, confirmPassword } = req.body as Record<
      string,
      unknown
    >

    if (
      typeof name !== 'string' ||
      typeof email !== 'string' ||
      typeof phone !== 'string' ||
      typeof password !== 'string' ||
      typeof confirmPassword !== 'string'
    ) {
      return res
        .status(400)
        .json({ message: 'Name, email, phone, password, and confirmPassword are required.' })
    }

    const nameTrim = name.trim()
    const phoneTrim = phone.trim()
    const emailNorm = email.trim().toLowerCase()

    if (!nameTrim || !emailNorm || !phoneTrim) {
      return res.status(400).json({ message: 'Name, email, and phone are required.' })
    }

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)
    if (!emailOk) {
      return res.status(400).json({ message: 'Enter a valid email.' })
    }

    const phoneNorm = phoneTrim.replace(/[^\d+]/g, '').trim()
    const phoneDigits = phoneNorm.replace(/\D/g, '')
    if (!phoneNorm || phoneDigits.length !== 10) {
      return res.status(400).json({ message: 'Enter a valid 10-digit phone number.' })
    }

    if (password.length < 6) {
      return res
        .status(400)
        .json({ message: 'Password must be at least 6 characters.' })
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' })
    }

    const existing = await UserModel.findOne({ email: emailNorm }).select('_id').lean()
    if (existing) return res.status(409).json({ message: 'Email already registered.' })

    const passwordHash = await bcrypt.hash(password, 10)
    const user = await UserModel.create({
      name: nameTrim,
      email: emailNorm,
      phone: phoneTrim,
      passwordHash,
    })

    return res.status(201).json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.get('/sellers', requireAdmin, async (_req, res) => {
  try {
    const sellers = await SellerModel.find()
      .sort({ createdAt: -1 })
      .select(
        'name email phone status role registrationNumber storeType onlineStore contactName website addressLine1 city region postalCode country taxNumber createdAt updatedAt',
      )
      .lean()

    return res.json({
      sellers: sellers.map((s) => ({
        id: String(s._id),
        name: s.name,
        email: s.email,
        phone: s.phone,
        status: s.status,
        role: (s.role as string | undefined) ?? 'seller',
        registrationNumber: s.registrationNumber ?? '',
        storeType: s.storeType ?? '',
        onlineStore: s.onlineStore ?? '',
        contactName: s.contactName ?? '',
        website: s.website ?? '',
        addressLine1: s.addressLine1 ?? '',
        city: s.city ?? '',
        region: s.region ?? '',
        postalCode: s.postalCode ?? '',
        country: s.country ?? '',
        taxNumber: s.taxNumber ?? '',
        createdAt: s.createdAt,
        updatedAt: s.updatedAt,
      })),
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.get('/sellers-stats', requireAdmin, async (_req, res) => {
  try {
    const totalSellers = await SellerModel.countDocuments()
    return res.json({ totalSellers })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.post('/sellers', requireAdmin, async (req, res) => {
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

    const requiredStrings = [
      name,
      email,
      phone,
      registrationNumber,
      storeType,
      onlineStore,
      contactName,
      addressLine1,
      city,
      region,
      postalCode,
      country,
      taxNumber,
      password,
      confirmPassword,
    ]

    if (requiredStrings.some((v) => typeof v !== 'string')) {
      return res.status(400).json({
        message:
          'Required fields are missing. Please complete business, contact, address, tax, and password details.',
      })
    }

    if (typeof website !== 'undefined' && typeof website !== 'string') {
      return res.status(400).json({ message: 'Website must be a string.' })
    }

    const nameTrim = (name as string).trim()
    const emailNorm = (email as string).trim().toLowerCase()
    const phoneTrim = (phone as string).trim()
    const registrationNumberTrim = (registrationNumber as string).trim()
    const storeTypeTrim = (storeType as string).trim()
    const onlineStoreTrim = (onlineStore as string).trim()
    const contactNameTrim = (contactName as string).trim()
    const websiteStr = typeof website === 'string' ? website.trim() : ''
    const addressLine1Trim = (addressLine1 as string).trim()
    const cityTrim = (city as string).trim()
    const regionTrim = (region as string).trim()
    const postalCodeTrim = (postalCode as string).trim()
    const countryTrim = (country as string).trim()
    const taxNumberTrim = (taxNumber as string).trim()

    const passwordStr = password as string
    const confirmPasswordStr = confirmPassword as string

    if (
      !nameTrim ||
      !emailNorm ||
      !phoneTrim ||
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

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)
    if (!emailOk) {
      return res.status(400).json({ message: 'Enter a valid email.' })
    }

    const phoneNorm = phoneTrim.replace(/[^\d+]/g, '').trim()
    const phoneDigits = phoneNorm.replace(/\D/g, '')
    if (!phoneNorm || phoneDigits.length !== 10) {
      return res.status(400).json({ message: 'Enter a valid 10-digit phone number.' })
    }

    if (passwordStr.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' })
    }
    if (passwordStr !== confirmPasswordStr) {
      return res.status(400).json({ message: 'Passwords do not match.' })
    }

    const existing = await SellerModel.findOne({ email: emailNorm }).select('_id').lean()
    if (existing) return res.status(409).json({ message: 'Email already registered.' })

    const passwordHash = await bcrypt.hash(passwordStr, 10)
    const seller = await SellerModel.create({
      name: nameTrim,
      email: emailNorm,
      phone: phoneTrim,
      registrationNumber: registrationNumberTrim,
      storeType: storeTypeTrim,
      onlineStore: onlineStoreTrim,
      contactName: contactNameTrim,
      website: websiteStr || undefined,
      addressLine1: addressLine1Trim,
      city: cityTrim,
      region: regionTrim,
      postalCode: postalCodeTrim,
      country: countryTrim,
      taxNumber: taxNumberTrim,
      passwordHash,
      status: 'approved',
      role: 'seller',
    })

    return res.status(201).json({
      seller: {
        id: String(seller._id),
        name: seller.name,
        email: seller.email,
        phone: seller.phone,
        status: seller.status,
        role: seller.role,
        registrationNumber: seller.registrationNumber,
        storeType: seller.storeType,
        onlineStore: seller.onlineStore,
        contactName: seller.contactName,
        website: seller.website ?? '',
        addressLine1: seller.addressLine1,
        city: seller.city,
        region: seller.region,
        postalCode: seller.postalCode,
        country: seller.country,
        taxNumber: seller.taxNumber,
        createdAt: seller.createdAt,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.delete('/sellers/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    const deleted = await SellerModel.findByIdAndDelete(id)
    if (!deleted) return res.status(404).json({ message: 'Seller not found.' })
    return res.json({ ok: true })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.put('/sellers/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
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
      role,
      status,
    } = req.body as Record<string, unknown>

    const allowedRoles = new Set(['customer', 'admin', 'seller'])
    const allowedStatuses = new Set(['pending', 'approved', 'rejected'])

    const allStrings = [
      name,
      email,
      phone,
      registrationNumber,
      storeType,
      onlineStore,
      contactName,
      addressLine1,
      city,
      region,
      postalCode,
      country,
      taxNumber,
      role,
      status,
    ]

    if (allStrings.some((v) => typeof v !== 'string')) {
      return res.status(400).json({
        message:
          'All required seller fields must be provided as strings (business, contact, address, tax, role, status).',
      })
    }

    const websiteStr = typeof website === 'string' ? website.trim() : ''

    const roleNormRaw = role as string
    const statusNormRaw = status as string
    const roleNorm = roleNormRaw.trim()
    const statusNorm = statusNormRaw.trim()
    if (!allowedRoles.has(roleNorm) || !allowedStatuses.has(statusNorm)) {
      return res.status(400).json({ message: 'Invalid role or status.' })
    }

    const nameTrim = (name as string).trim()
    const emailNorm = (email as string).trim().toLowerCase()
    const phoneTrim = (phone as string).trim()

    const registrationNumberTrim = (registrationNumber as string).trim()
    const storeTypeTrim = (storeType as string).trim()
    const onlineStoreTrim = (onlineStore as string).trim()
    const contactNameTrim = (contactName as string).trim()
    const addressLine1Trim = (addressLine1 as string).trim()
    const cityTrim = (city as string).trim()
    const regionTrim = (region as string).trim()
    const postalCodeTrim = (postalCode as string).trim()
    const countryTrim = (country as string).trim()
    const taxNumberTrim = (taxNumber as string).trim()

    const requiredNonEmpty = [
      nameTrim,
      emailNorm,
      phoneTrim,
      registrationNumberTrim,
      storeTypeTrim,
      onlineStoreTrim,
      contactNameTrim,
      addressLine1Trim,
      cityTrim,
      regionTrim,
      postalCodeTrim,
      countryTrim,
      taxNumberTrim,
    ]

    if (requiredNonEmpty.some((v) => !v)) {
      return res.status(400).json({ message: 'All required seller fields must be non-empty.' })
    }

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)
    if (!emailOk) {
      return res.status(400).json({ message: 'Enter a valid email.' })
    }

    const phoneNorm = phoneTrim.replace(/[^\d+]/g, '').trim()
    const phoneDigits = phoneNorm.replace(/\D/g, '')
    if (!phoneNorm || phoneDigits.length !== 10) {
      return res.status(400).json({ message: 'Enter a valid 10-digit phone number.' })
    }

    const target = await SellerModel.findById(id)
    if (!target) return res.status(404).json({ message: 'Seller not found.' })

    const emailExisting = await SellerModel.findOne({
      email: emailNorm,
      _id: { $ne: id },
    }).select('_id').lean()

    if (emailExisting) return res.status(409).json({ message: 'Email already in use.' })

    target.name = nameTrim
    target.email = emailNorm
    target.phone = phoneTrim

    target.registrationNumber = registrationNumberTrim
    target.storeType = storeTypeTrim
    target.onlineStore = onlineStoreTrim
    target.contactName = contactNameTrim
    target.website = websiteStr || undefined

    target.addressLine1 = addressLine1Trim
    target.city = cityTrim
    target.region = regionTrim
    target.postalCode = postalCodeTrim
    target.country = countryTrim
    target.taxNumber = taxNumberTrim

    target.role = roleNorm as (typeof target)['role']
    target.status = statusNorm as (typeof target)['status']

    // Avoid validation issues when older seller docs are missing fields added later.
    await target.save({ validateBeforeSave: false })

    return res.json({
      seller: {
        id: String(target._id),
        name: target.name,
        email: target.email,
        phone: target.phone,
        status: target.status,
        role: target.role,
        registrationNumber: target.registrationNumber,
        storeType: target.storeType,
        onlineStore: target.onlineStore,
        contactName: target.contactName,
        website: target.website ?? '',
        addressLine1: target.addressLine1,
        city: target.city,
        region: target.region,
        postalCode: target.postalCode,
        country: target.country,
        taxNumber: target.taxNumber,
        updatedAt: target.updatedAt,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

adminRouter.put('/users/:id', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params
    const { name, email, phone } = req.body as Record<string, unknown>

    if (typeof name !== 'string' || typeof email !== 'string' || typeof phone !== 'string') {
      return res.status(400).json({ message: 'Name, email, and phone are required.' })
    }

    const nameTrim = name.trim()
    const phoneTrim = phone.trim()
    const emailNorm = email.trim().toLowerCase()

    if (!nameTrim || !emailNorm || !phoneTrim) {
      return res.status(400).json({ message: 'Name, email, and phone are required.' })
    }

    const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)
    if (!emailOk) {
      return res.status(400).json({ message: 'Enter a valid email.' })
    }

    const phoneNorm = phoneTrim.replace(/[^\d+]/g, '').trim()
    const phoneDigits = phoneNorm.replace(/\D/g, '')
    if (!phoneNorm || phoneDigits.length !== 10) {
      return res.status(400).json({ message: 'Enter a valid 10-digit phone number.' })
    }

    const target = await UserModel.findById(id)
    if (!target) return res.status(404).json({ message: 'User not found.' })

    const existing = await UserModel.findOne({
      email: emailNorm,
      _id: { $ne: id },
    })
      .select('_id')
      .lean()

    if (existing) return res.status(409).json({ message: 'Email already in use.' })

    target.name = nameTrim
    target.email = emailNorm
    target.phone = phoneTrim
    await target.save()

    return res.json({
      user: {
        id: String(target._id),
        name: target.name,
        email: target.email,
        phone: target.phone,
        updatedAt: target.updatedAt,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

attachMachineryAdminRoutes(adminRouter)

attachConsultationManagementRoutes(adminRouter)

attachAdminFertilizerRoutes(adminRouter)

attachAdminEngagementRoutes(adminRouter)
attachAdminAgriRoutes(adminRouter)
attachAdminSellerAgriListingRoutes(adminRouter)

attachAdminNotificationRoutes(adminRouter)
