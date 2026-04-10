import { isValidEmail, normalizePhone } from './registrationFieldErrors'

export type CheckoutFields = {
  firstName: string
  lastName: string
  address: string
  district: string
  phone: string
  email: string
  cardNumber: string
  cardName: string
  cardExpiry: string
  cardCvv: string
}

export type CheckoutErrorKey = keyof CheckoutFields

function parseExpiryMMYY(raw: string): { month: number; fullYear: number } | null {
  const m = raw.trim().match(/^(\d{2})\s*\/\s*(\d{2})$/)
  if (!m) return null
  const month = parseInt(m[1], 10)
  const yy = parseInt(m[2], 10)
  if (month < 1 || month > 12) return null
  return { month, fullYear: 2000 + yy }
}

export function computeCheckoutErrors(
  v: CheckoutFields,
  needsCard: boolean,
): Partial<Record<CheckoutErrorKey, string>> {
  const e: Partial<Record<CheckoutErrorKey, string>> = {}

  const fn = v.firstName.trim()
  if (!fn) e.firstName = 'First name is required.'
  else if (/\d/.test(fn)) e.firstName = 'First name cannot contain numbers.'

  const ln = v.lastName.trim()
  if (!ln) e.lastName = 'Last name is required.'
  else if (/\d/.test(ln)) e.lastName = 'Last name cannot contain numbers.'

  if (!v.address.trim()) e.address = 'Address is required.'
  if (!v.district.trim()) e.district = 'Please select a district.'

  const p = normalizePhone(v.phone)
  if (!p) e.phone = 'Phone number is required.'
  else if (p.replace(/\D/g, '').length !== 10) {
    e.phone = 'Enter a valid 10-digit phone number.'
  }

  if (!v.email.trim()) e.email = 'Email is required.'
  else if (!isValidEmail(v.email)) e.email = 'Enter a valid email.'

  if (needsCard) {
    if (!v.cardName.trim()) e.cardName = 'Name on card is required.'

    const expRaw = v.cardExpiry.trim()
    if (!expRaw) e.cardExpiry = 'Expiration is required.'
    else {
      const parsed = parseExpiryMMYY(expRaw)
      if (!parsed) e.cardExpiry = 'Use MM/YY format (e.g. 12/28).'
      else {
        const now = new Date()
        const curY = now.getFullYear()
        const curM = now.getMonth() + 1
        if (parsed.fullYear < curY || (parsed.fullYear === curY && parsed.month < curM)) {
          e.cardExpiry = 'Card has expired.'
        }
      }
    }

    const cvv = v.cardCvv.replace(/\s/g, '')
    if (!cvv) e.cardCvv = 'CVV is required.'
    else if (!/^\d{3}$/.test(cvv)) e.cardCvv = 'CVV must be exactly 3 digits.'
  }

  return e
}
