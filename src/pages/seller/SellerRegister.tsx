import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import { normalizePhone } from '../../utils/registrationFieldErrors'

type SellerRegisterValues = {
  businessName: string
  businessRegNumber: string
  storeType: string
  onlineStore: string

  contactName: string
  contactPhone: string
  contactEmail: string
  website: string

  addressLine1: string
  city: string
  region: string
  postalCode: string
  country: string

  taxNumber: string

  password: string
  confirmPassword: string
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export default function SellerRegister() {
  const [values, setValues] = useState<SellerRegisterValues>({
    businessName: '',
    businessRegNumber: '',
    storeType: '',
    onlineStore: '',

    contactName: '',
    contactPhone: '',
    contactEmail: '',
    website: '',

    addressLine1: '',
    city: '',
    region: '',
    postalCode: '',
    country: '',

    taxNumber: '',

    password: '',
    confirmPassword: '',
  })

  const [touched, setTouched] = useState<
    Partial<Record<keyof SellerRegisterValues, boolean>>
  >({})
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [businessRegNumberServerError, setBusinessRegNumberServerError] = useState<string | null>(null)
  const [businessRegNumberChecking, setBusinessRegNumberChecking] = useState(false)
  const navigate = useNavigate()

  const errors = useMemo(() => {
    const next: Partial<Record<keyof SellerRegisterValues, string>> = {}

    if (!values.businessName.trim()) next.businessName = 'Business name is required.'
    if (!values.businessRegNumber.trim())
      next.businessRegNumber = 'Registration number is required.'
    if (!values.storeType.trim()) next.storeType = 'Store type is required.'
    if (!values.onlineStore.trim()) next.onlineStore = 'Online store is required.'

    if (!values.contactName.trim()) next.contactName = 'Contact name is required.'

    if (!values.contactEmail.trim()) next.contactEmail = 'Email is required.'
    else if (!isValidEmail(values.contactEmail)) next.contactEmail = 'Enter a valid email.'

    const normalizedPhone = normalizePhone(values.contactPhone)
    if (!normalizedPhone) next.contactPhone = 'Phone number is required.'
    else if (normalizedPhone.replace(/\D/g, '').length !== 10) {
      next.contactPhone = 'Enter a valid 10-digit phone number.'
    }

    if (!values.addressLine1.trim()) next.addressLine1 = 'Address is required.'
    if (!values.city.trim()) next.city = 'City is required.'
    if (!values.region.trim()) next.region = 'Region is required.'
    if (!values.postalCode.trim()) next.postalCode = 'Postal code is required.'
    if (!values.country.trim()) next.country = 'Country is required.'

    if (!values.taxNumber.trim()) next.taxNumber = 'Tax number is required.'

    if (!values.password) next.password = 'Password is required.'
    else if (values.password.length < 6) {
      next.password = 'Password must be at least 6 characters.'
    }

    if (!values.confirmPassword) next.confirmPassword = 'Confirm your password.'
    else if (values.confirmPassword !== values.password) {
      next.confirmPassword = 'Passwords do not match.'
    }

    return next
  }, [
    values.businessName,
    values.businessRegNumber,
    values.storeType,
    values.onlineStore,
    values.contactName,
    values.contactEmail,
    values.contactPhone,
    values.addressLine1,
    values.city,
    values.region,
    values.postalCode,
    values.country,
    values.taxNumber,
    values.password,
    values.confirmPassword,
  ])

  const canSubmit = Object.keys(errors).length === 0 && !submitting

  // Live validation: show "Registration ID already registered" right after typing.
  useEffect(() => {
    const regTrimmed = values.businessRegNumber.trim()
    if (!regTrimmed) {
      setBusinessRegNumberServerError(null)
      setBusinessRegNumberChecking(false)
      return
    }

    setBusinessRegNumberServerError(null)
    setBusinessRegNumberChecking(true)

    const t = window.setTimeout(async () => {
      try {
        const res = await fetch(
          apiUrl(
            `/api/seller/registration-number-exists?registrationNumber=${encodeURIComponent(regTrimmed)}`,
          ),
          { credentials: 'include' },
        )
        const data = (await res.json().catch(() => null)) as
          | { exists?: boolean; message?: string }
          | null
        if (res.ok && typeof data?.exists === 'boolean') {
          setBusinessRegNumberServerError(
            data.exists ? 'Registration ID already registered.' : null,
          )
        }
      } catch {
        // Ignore network errors; the submit button still has server-side validation.
      } finally {
        setBusinessRegNumberChecking(false)
      }
    }, 450)

    return () => window.clearTimeout(t)
  }, [values.businessRegNumber])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setBusinessRegNumberServerError(null)
    setTouched({
      businessName: true,
      businessRegNumber: true,
      storeType: true,
      onlineStore: true,
      contactName: true,
      contactPhone: true,
      contactEmail: true,
      website: true,
      addressLine1: true,
      city: true,
      region: true,
      postalCode: true,
      country: true,
      taxNumber: true,
      password: true,
      confirmPassword: true,
    })
    if (!canSubmit) return

    setSubmitting(true)
    try {
      const payload = {
        name: values.businessName.trim(),
        email: values.contactEmail.trim(),
        phone: values.contactPhone.trim(),
        registrationNumber: values.businessRegNumber.trim(),
        storeType: values.storeType.trim(),
        onlineStore: values.onlineStore.trim(),
        contactName: values.contactName.trim(),
        website: values.website.trim() || undefined,
        addressLine1: values.addressLine1.trim(),
        city: values.city.trim(),
        region: values.region.trim(),
        postalCode: values.postalCode.trim(),
        country: values.country.trim(),
        taxNumber: values.taxNumber.trim(),
        password: values.password,
        confirmPassword: values.confirmPassword,
      }

      const res = await fetch(apiUrl('/api/seller/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(payload),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string }
        | null

      if (!res.ok) {
        const msg = data?.message || `Registration failed (HTTP ${res.status}).`
        // Backend uniqueness validation for registration id.
        if (msg === 'Registration ID already registered.') {
          setBusinessRegNumberServerError(msg)
          setFormError(null)
          return
        }

        setFormError(msg)
        return
      }

      navigate('/seller/dashboard', { replace: true })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Registration failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth auth--fullscreen">
      <div className="auth__card">
        <div className="auth__head">
          <img
            src="/logo.png"
            alt="GoviSmart"
            className="auth__logo"
            width={220}
            height={72}
          />
          <h1 className="auth__title">Seller Registration</h1>
          <p className="auth__subtitle">
            Register as a seller, then add seeds and tools. Each product is reviewed by an administrator
            before it goes live; the customer price includes a platform commission on your base price.
          </p>
        </div>

        <form className="form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="auth__formError" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="sellerSection">
            <h2 className="sellerSection__title">Business Information</h2>
            <div className="sellerGrid2">
              <div className="field">
                <label className="field__label" htmlFor="biz-name">
                  Business name
                </label>
                <input
                  id="biz-name"
                  className="field__input"
                  type="text"
                  value={values.businessName}
                  onBlur={() => setTouched((t) => ({ ...t, businessName: true }))}
                  onChange={(e) => setValues((v) => ({ ...v, businessName: e.target.value }))}
                  aria-invalid={Boolean(touched.businessName && errors.businessName)}
                  required
                />
                {touched.businessName && errors.businessName ? (
                  <p className="field__error">{errors.businessName}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="biz-reg">
                  Registration / ID
                </label>
                <input
                  id="biz-reg"
                  className="field__input"
                  type="text"
                  value={values.businessRegNumber}
                  onBlur={() =>
                    setTouched((t) => ({ ...t, businessRegNumber: true }))
                  }
                  onChange={(e) => {
                    setBusinessRegNumberServerError(null)
                    setValues((v) => ({ ...v, businessRegNumber: e.target.value }))
                  }}
                  aria-invalid={Boolean(
                    (touched.businessRegNumber && errors.businessRegNumber) ||
                      businessRegNumberServerError,
                  )}
                  required
                />
                {touched.businessRegNumber && errors.businessRegNumber ? (
                  <p className="field__error">{errors.businessRegNumber}</p>
                ) : null}
                {businessRegNumberServerError ? (
                  <p className="field__error">{businessRegNumberServerError}</p>
                ) : null}
              </div>
            </div>

            <div className="sellerGrid2" style={{ marginTop: '0.9rem' }}>
              <div className="field">
                <label className="field__label" htmlFor="store-type">
                  Store type
                </label>
                <select
                  id="store-type"
                  className="field__input"
                  value={values.storeType}
                  onBlur={() => setTouched((t) => ({ ...t, storeType: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, storeType: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.storeType && errors.storeType)}
                  required
                >
                  <option value="">Select…</option>
                  <option value="Online Store">Online Store</option>
                  <option value="Offline Store">Offline Store</option>
                  <option value="Online + Offline">Online + Offline</option>
                </select>
                {touched.storeType && errors.storeType ? (
                  <p className="field__error">{errors.storeType}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="online-store">
                  Online store name
                </label>
                <input
                  id="online-store"
                  className="field__input"
                  type="text"
                  value={values.onlineStore}
                  onBlur={() => setTouched((t) => ({ ...t, onlineStore: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, onlineStore: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.onlineStore && errors.onlineStore)}
                  required
                />
                {touched.onlineStore && errors.onlineStore ? (
                  <p className="field__error">{errors.onlineStore}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="sellerSection">
            <h2 className="sellerSection__title">Contact Information</h2>
            <div className="sellerGrid2">
              <div className="field">
                <label className="field__label" htmlFor="contact-name">
                  Contact person
                </label>
                <input
                  id="contact-name"
                  className="field__input"
                  type="text"
                  value={values.contactName}
                  onBlur={() => setTouched((t) => ({ ...t, contactName: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, contactName: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.contactName && errors.contactName)}
                  required
                />
                {touched.contactName && errors.contactName ? (
                  <p className="field__error">{errors.contactName}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="contact-phone">
                  Phone number
                </label>
                <input
                  id="contact-phone"
                  className="field__input"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="07X XXX XXXX"
                  value={values.contactPhone}
                  onBlur={() => setTouched((t) => ({ ...t, contactPhone: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, contactPhone: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.contactPhone && errors.contactPhone)}
                  required
                />
                {touched.contactPhone && errors.contactPhone ? (
                  <p className="field__error">{errors.contactPhone}</p>
                ) : null}
              </div>
            </div>

            <div className="sellerGrid2" style={{ marginTop: '0.9rem' }}>
              <div className="field">
                <label className="field__label" htmlFor="contact-email">
                  Contact email
                </label>
                <input
                  id="contact-email"
                  className="field__input"
                  type="email"
                  inputMode="email"
                  value={values.contactEmail}
                  onBlur={() => setTouched((t) => ({ ...t, contactEmail: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, contactEmail: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.contactEmail && errors.contactEmail)}
                  required
                />
                {touched.contactEmail && errors.contactEmail ? (
                  <p className="field__error">{errors.contactEmail}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="website">
                  Website (Optional)
                </label>
                <input
                  id="website"
                  className="field__input"
                  type="text"
                  value={values.website}
                  onBlur={() => setTouched((t) => ({ ...t, website: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, website: e.target.value }))
                  }
                />
              </div>
            </div>
          </div>

          <div className="sellerSection">
            <h2 className="sellerSection__title">Business Address</h2>
            <div className="field">
              <label className="field__label" htmlFor="address-line1">
                Address line
              </label>
              <input
                id="address-line1"
                className="field__input"
                type="text"
                value={values.addressLine1}
                onBlur={() => setTouched((t) => ({ ...t, addressLine1: true }))}
                onChange={(e) =>
                  setValues((v) => ({ ...v, addressLine1: e.target.value }))
                }
                aria-invalid={Boolean(touched.addressLine1 && errors.addressLine1)}
                required
              />
              {touched.addressLine1 && errors.addressLine1 ? (
                <p className="field__error">{errors.addressLine1}</p>
              ) : null}
            </div>

            <div className="sellerGrid3" style={{ marginTop: '0.9rem' }}>
              <div className="field">
                <label className="field__label" htmlFor="city">
                  City
                </label>
                <input
                  id="city"
                  className="field__input"
                  type="text"
                  value={values.city}
                  onBlur={() => setTouched((t) => ({ ...t, city: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, city: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.city && errors.city)}
                  required
                />
                {touched.city && errors.city ? (
                  <p className="field__error">{errors.city}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="region">
                  Region / District
                </label>
                <input
                  id="region"
                  className="field__input"
                  type="text"
                  value={values.region}
                  onBlur={() => setTouched((t) => ({ ...t, region: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, region: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.region && errors.region)}
                  required
                />
                {touched.region && errors.region ? (
                  <p className="field__error">{errors.region}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="postal-code">
                  Postal code
                </label>
                <input
                  id="postal-code"
                  className="field__input"
                  type="text"
                  value={values.postalCode}
                  onBlur={() => setTouched((t) => ({ ...t, postalCode: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, postalCode: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.postalCode && errors.postalCode)}
                  required
                />
                {touched.postalCode && errors.postalCode ? (
                  <p className="field__error">{errors.postalCode}</p>
                ) : null}
              </div>
            </div>

            <div className="field" style={{ marginTop: '0.9rem' }}>
              <label className="field__label" htmlFor="country">
                Country
              </label>
              <input
                id="country"
                className="field__input"
                type="text"
                value={values.country}
                onBlur={() => setTouched((t) => ({ ...t, country: true }))}
                onChange={(e) =>
                  setValues((v) => ({ ...v, country: e.target.value }))
                }
                aria-invalid={Boolean(touched.country && errors.country)}
                required
              />
              {touched.country && errors.country ? (
                <p className="field__error">{errors.country}</p>
              ) : null}
            </div>
          </div>

          <div className="sellerSection">
            <h2 className="sellerSection__title">Tax Information</h2>
            <div className="field">
              <label className="field__label" htmlFor="tax-number">
                Tax number
              </label>
              <input
                id="tax-number"
                className="field__input"
                type="text"
                value={values.taxNumber}
                onBlur={() => setTouched((t) => ({ ...t, taxNumber: true }))}
                onChange={(e) =>
                  setValues((v) => ({ ...v, taxNumber: e.target.value }))
                }
                aria-invalid={Boolean(touched.taxNumber && errors.taxNumber)}
                required
              />
              {touched.taxNumber && errors.taxNumber ? (
                <p className="field__error">{errors.taxNumber}</p>
              ) : null}
            </div>
          </div>

          <div className="sellerSection">
            <h2 className="sellerSection__title">Login Details</h2>
            <div className="sellerGrid2">
              <div className="field">
                <label className="field__label" htmlFor="seller-password">
                  Password
                </label>
                <input
                  id="seller-password"
                  className="field__input"
                  type="password"
                  value={values.password}
                  onBlur={() => setTouched((t) => ({ ...t, password: true }))}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, password: e.target.value }))
                  }
                  aria-invalid={Boolean(touched.password && errors.password)}
                  required
                />
                {touched.password && errors.password ? (
                  <p className="field__error">{errors.password}</p>
                ) : null}
              </div>

              <div className="field">
                <label className="field__label" htmlFor="seller-confirmPassword">
                  Confirm password
                </label>
                <input
                  id="seller-confirmPassword"
                  className="field__input"
                  type="password"
                  value={values.confirmPassword}
                  onBlur={() =>
                    setTouched((t) => ({ ...t, confirmPassword: true }))
                  }
                  onChange={(e) =>
                    setValues((v) => ({ ...v, confirmPassword: e.target.value }))
                  }
                  aria-invalid={Boolean(
                    touched.confirmPassword && errors.confirmPassword,
                  )}
                  required
                />
                {touched.confirmPassword && errors.confirmPassword ? (
                  <p className="field__error">{errors.confirmPassword}</p>
                ) : null}
              </div>
            </div>

            <p className="sellerRequiredNote">* Required fields</p>
          </div>

          <button className="auth__submit" type="submit" disabled={!canSubmit}>
            {submitting ? 'Creating…' : 'Register'}
          </button>
        </form>

        <p className="auth__foot">
          Already have an account? <Link to="/seller/login">Log in</Link>
        </p>
      </div>
    </div>
  )
}

