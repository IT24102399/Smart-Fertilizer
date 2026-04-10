import type { RequestHandler } from 'express'
import jwt from 'jsonwebtoken'

const ADMIN_COOKIE_NAME = process.env.ADMIN_COOKIE_NAME || 'govismart_admin'
const JWT_SECRET = process.env.JWT_SECRET || ''

type AdminPayload = {
  role?: string
  sub?: string
}

export const requireAdmin: RequestHandler = (req, res, next) => {
  if (!JWT_SECRET) {
    return res.status(500).json({ message: 'Auth misconfigured.' })
  }

  const token = req.cookies?.[ADMIN_COOKIE_NAME] as string | undefined
  if (!token) {
    return res.status(401).json({ message: 'Unauthorized.' })
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as AdminPayload
    if (payload.role !== 'admin' || typeof payload.sub !== 'string') {
      return res.status(403).json({ message: 'Forbidden.' })
    }
    res.locals.admin = { sub: payload.sub }
    next()
  } catch {
    return res.status(401).json({ message: 'Unauthorized.' })
  }
}
