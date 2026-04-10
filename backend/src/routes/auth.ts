import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import type { SignOptions } from 'jsonwebtoken'
import { Router } from 'express'

import { UserModel } from '../models/User'
import { requireUser } from '../middleware/requireUser'

const COOKIE_NAME = process.env.AUTH_COOKIE_NAME || 'govismart_auth'
const ADMIN_COOKIE_NAME = process.env.ADMIN_COOKIE_NAME || 'govismart_admin'
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@govismart.lk').trim().toLowerCase()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123'
const JWT_SECRET = process.env.JWT_SECRET || ''
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d'

if (!JWT_SECRET) {
  // eslint-disable-next-line no-console
  console.warn('Warning: Missing JWT_SECRET; auth routes will not work until it is set.')
}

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

function signAuthToken(userId: string) {
  if (!JWT_SECRET) return ''
  const options: SignOptions = { expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  return jwt.sign({ sub: userId }, JWT_SECRET, options)
}

function signAdminToken() {
  if (!JWT_SECRET) return ''
  const options: SignOptions = { expiresIn: JWT_EXPIRES_IN as SignOptions['expiresIn'] }
  return jwt.sign({ role: 'admin', sub: 'admin' }, JWT_SECRET, options)
}

export const authRouter = Router()

authRouter.post('/register', async (req, res) => {
  try {
    const { name, email, phone, password, confirmPassword } = req.body as Record<
      string,
      unknown
    >

    if (typeof name !== 'string' || typeof email !== 'string' || typeof phone !== 'string') {
      return res.status(400).json({ message: 'Name, email, and phone are required.' })
    }
    if (typeof password !== 'string' || typeof confirmPassword !== 'string') {
      return res.status(400).json({ message: 'Password and confirm password are required.' })
    }

    const emailNorm = email.trim().toLowerCase()
    if (!emailNorm) return res.status(400).json({ message: 'Email is required.' })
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
      name: name.trim(),
      email: emailNorm,
      phone: phone.trim(),
      passwordHash,
    })

    const token = signAuthToken(String(user._id))
    if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })

    res.cookie(COOKIE_NAME, token, getCookieOptions())

    return res.status(201).json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
    })
  } catch (err) {
    return res.status(500).json({ message: 'Server error.' })
  }
})

authRouter.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body as Record<string, unknown>

    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ message: 'Email and password are required.' })
    }

    const emailNorm = email.trim().toLowerCase()
    if (!emailNorm) return res.status(400).json({ message: 'Email is required.' })

    // Admin: hardcoded credentials (overridable in backend/.env)
    if (emailNorm === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
      const token = signAdminToken()
      if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })
      res.cookie(ADMIN_COOKIE_NAME, token, getCookieOptions())
      return res.json({ role: 'admin', admin: { email: ADMIN_EMAIL } })
    }

    const user = await UserModel.findOne({ email: emailNorm })
    if (!user) return res.status(401).json({ message: 'Invalid credentials.' })

    const ok = await bcrypt.compare(password, user.passwordHash)
    if (!ok) return res.status(401).json({ message: 'Invalid credentials.' })

    const token = signAuthToken(String(user._id))
    if (!token) return res.status(500).json({ message: 'Auth misconfigured.' })

    res.cookie(COOKIE_NAME, token, getCookieOptions())

    return res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

authRouter.post('/logout', async (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' })
  return res.json({ ok: true })
})

authRouter.get('/me', requireUser, async (_req, res) => {
  try {
    const userId = res.locals.user?.sub as string | undefined
    if (!userId) return res.status(401).json({ message: 'Unauthorized.' })

    const user = await UserModel.findById(userId)
      .select('name email phone')
      .lean()

    if (!user) return res.status(401).json({ message: 'Unauthorized.' })

    return res.json({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

authRouter.patch('/profile', requireUser, async (req, res) => {
  try {
    const userId = res.locals.user?.sub as string | undefined
    if (!userId) return res.status(401).json({ message: 'Unauthorized.' })

    const body = req.body as Record<string, unknown>
    const { name, email, phone, currentPassword, newPassword, confirmPassword } = body

    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Name is required.' })
    }
    if (typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ message: 'Email is required.' })
    }
    const emailNorm = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      return res.status(400).json({ message: 'Enter a valid email.' })
    }
    if (typeof phone !== 'string' || !phone.trim()) {
      return res.status(400).json({ message: 'Phone is required.' })
    }
    const phoneDigits = phone.replace(/\D/g, '')
    if (phoneDigits.length < 9) {
      return res.status(400).json({ message: 'Enter a valid phone number.' })
    }

    const cur =
      typeof currentPassword === 'string' ? currentPassword : ''
    const next =
      typeof newPassword === 'string' ? newPassword : ''
    const conf =
      typeof confirmPassword === 'string' ? confirmPassword : ''

    const passwordAttempt = cur.length > 0 || next.length > 0 || conf.length > 0

    if (passwordAttempt) {
      if (!cur) {
        return res.status(400).json({ message: 'Enter your current password to set a new one.' })
      }
      if (next.length < 6) {
        return res
          .status(400)
          .json({ message: 'New password must be at least 6 characters.' })
      }
      if (next !== conf) {
        return res.status(400).json({ message: 'New password and confirmation do not match.' })
      }
    }

    const taken = await UserModel.findOne({
      email: emailNorm,
      _id: { $ne: userId },
    })
      .select('_id')
      .lean()
    if (taken) {
      return res.status(409).json({ message: 'Email already in use.' })
    }

    const user = await UserModel.findById(userId)
    if (!user) return res.status(401).json({ message: 'Unauthorized.' })

    if (passwordAttempt) {
      const match = await bcrypt.compare(cur, user.passwordHash)
      if (!match) {
        return res.status(400).json({ message: 'Current password is incorrect.' })
      }
      user.passwordHash = await bcrypt.hash(next, 10)
    }

    user.name = name.trim()
    user.email = emailNorm
    user.phone = phone.trim()
    await user.save()

    return res.json({
      user: {
        id: userId,
        name: user.name,
        email: user.email,
        phone: user.phone,
      },
    })
  } catch {
    return res.status(500).json({ message: 'Server error.' })
  }
})

