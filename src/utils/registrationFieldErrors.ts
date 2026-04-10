export type RegistrationFormValues = {
  name: string
  email: string
  phone: string
  password: string
  confirmPassword: string
}

/** Name, email, and phone only — same rules as Register for those fields. */
export type UserProfileFields = {
  name: string
  email: string
  phone: string
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export function normalizePhone(phone: string) {
  return phone.replace(/[^\d+]/g, '').trim()
}

export function userProfileFieldErrors(
  values: UserProfileFields,
): Partial<Record<keyof UserProfileFields, string>> {
  const next: Partial<Record<keyof UserProfileFields, string>> = {}

  const name = values.name.trim()
  if (!name) next.name = 'Name is required.'
  else if (/\d/.test(name)) next.name = 'Name cannot contain numbers.'

  if (!values.email.trim()) next.email = 'Email is required.'
  else if (!isValidEmail(values.email)) next.email = 'Enter a valid email.'

  const phone = normalizePhone(values.phone)
  if (!phone) next.phone = 'Phone number is required.'
  else if (phone.replace(/\D/g, '').length !== 10) {
    next.phone = 'Enter a valid 10-digit phone number.'
  }

  return next
}

/** Same rules as the public Register form (per-field messages). */
export function registrationFieldErrors(
  values: RegistrationFormValues,
): Partial<Record<keyof RegistrationFormValues, string>> {
  const next: Partial<Record<keyof RegistrationFormValues, string>> = {
    ...userProfileFieldErrors(values),
  }

  if (!values.password) next.password = 'Password is required.'
  else if (values.password.length < 6) {
    next.password = 'Password must be at least 6 characters.'
  }

  if (!values.confirmPassword) {
    next.confirmPassword = 'Confirm your password.'
  } else if (values.confirmPassword !== values.password) {
    next.confirmPassword = 'Passwords do not match.'
  }

  return next
}
