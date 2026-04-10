import { FERTILIZER_PRODUCTS } from '../data/fertilizerProducts'
import { isValidEmail, normalizePhone } from './registrationFieldErrors'

export type AdminFertilizerCreatePayment = 'credit' | 'debit' | 'cod'

function parseExpiryMMYY(raw: string): { month: number; fullYear: number } | null {
  const m = raw.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/)
  if (!m) return null
  const month = parseInt(m[1], 10)
  const yy = parseInt(m[2], 10)
  if (month < 1 || month > 12) return null
  return { month, fullYear: 2000 + yy }
}

function expiryValidNotPast(raw: string): boolean {
  const parsed = parseExpiryMMYY(raw)
  if (!parsed) return false
  const now = new Date()
  const curY = now.getFullYear()
  const curM = now.getMonth() + 1
  if (parsed.fullYear < curY || (parsed.fullYear === curY && parsed.month < curM)) return false
  return true
}

export function isValidMongoObjectIdHex(s: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(s.trim())
}

/** Returns a map of field key → message. Empty object means valid. */
export function computeAdminFertilizerCreateErrors(params: {
  qtyById: Record<string, string>
  createUserId: string
  cFirst: string
  cLast: string
  cPhone: string
  cEmail: string
  cAddress: string
  cDistrict: string
  cPayment: AdminFertilizerCreatePayment
  cCardName: string
  cCardExpiry: string
  cCardCvv: string
}): Record<string, string> {
  const e: Record<string, string> = {}

  let hasPositiveLine = false
  for (const p of FERTILIZER_PRODUCTS) {
    const raw = (params.qtyById[p.id] ?? '').trim()
    if (!raw) continue
    const q = Number(raw)
    if (!Number.isFinite(q) || q <= 0) {
      e[`line_${p.id}`] = `Enter a valid quantity for ${p.name}.`
    } else {
      hasPositiveLine = true
    }
  }
  if (!hasPositiveLine) {
    e.lines = 'Add at least one product with quantity greater than zero.'
  }

  const uid = params.createUserId.trim()
  if (uid && !isValidMongoObjectIdHex(uid)) {
    e.userId = 'Enter a valid 24-character MongoDB ObjectId or leave blank for guest.'
  }

  const fn = params.cFirst.trim()
  if (!fn) e.cFirst = 'First name is required.'
  else if (/\d/.test(fn)) e.cFirst = 'First name cannot contain numbers.'

  const ln = params.cLast.trim()
  if (!ln) e.cLast = 'Last name is required.'
  else if (/\d/.test(ln)) e.cLast = 'Last name cannot contain numbers.'

  const ph = normalizePhone(params.cPhone)
  if (!ph) e.cPhone = 'Phone number is required.'
  else if (ph.replace(/\D/g, '').length !== 10) {
    e.cPhone = 'Enter a valid 10-digit phone number.'
  }

  if (!params.cEmail.trim()) e.cEmail = 'Email is required.'
  else if (!isValidEmail(params.cEmail)) e.cEmail = 'Enter a valid email.'

  if (!params.cAddress.trim()) e.cAddress = 'Address is required.'
  if (!params.cDistrict.trim()) e.cDistrict = 'Please select a district.'

  const needsCard = params.cPayment === 'credit' || params.cPayment === 'debit'
  if (needsCard) {
    if (!params.cCardName.trim()) e.cCardName = 'Name on card is required.'
    const exp = params.cCardExpiry.trim()
    if (!exp) e.cCardExpiry = 'Expiration is required.'
    else if (!parseExpiryMMYY(exp)) e.cCardExpiry = 'Use MM/YY format (e.g. 12/28).'
    else if (!expiryValidNotPast(exp)) e.cCardExpiry = 'Card has expired or invalid date.'

    const cvv = params.cCardCvv.replace(/\s/g, '')
    if (!cvv) e.cCardCvv = 'CVV is required.'
    else if (!/^\d{3}$/.test(cvv)) e.cCardCvv = 'CVV must be exactly 3 digits.'
  }

  return e
}
