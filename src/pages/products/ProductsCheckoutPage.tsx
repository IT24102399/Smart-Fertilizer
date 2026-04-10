import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import '../../pages/fertilizer/fertilizerStore.css'

import { apiUrl } from '../../apiBase'
import {
  computeCheckoutErrors,
  type CheckoutErrorKey,
} from '../../utils/checkoutValidation'
import { SRI_LANKA_DISTRICTS } from '../../data/sriLankaDistricts'
import { useAgriCart } from '../../context/AgriCartContext'
import { useAgriCatalog } from '../../context/AgriCatalogContext'

const DELIVERY_RS_DEFAULT = 350

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

type PaymentMethod = 'credit' | 'debit' | 'cod'

type LocationState = {
  district?: string
  deliveryRs?: number
  discountRs?: number
  coupon?: string | null
  grandTotal?: number
}

function maskCard(num: string) {
  const digits = num.replace(/\D/g, '')
  const last = digits.slice(-4)
  if (last.length === 0) return '—'
  return `**** **** **** ${last}`
}

export default function ProductsCheckoutPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const { lines, subtotalRs, clearCart } = useAgriCart()
  const { getById } = useAgriCatalog()
  const pre = (location.state as LocationState | null) ?? {}

  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [address, setAddress] = useState('')
  const [address2, setAddress2] = useState('')
  const [country] = useState('Sri Lanka')
  const [district, setDistrict] = useState(pre.district ?? '')
  const [postal, setPostal] = useState('')
  const [payment, setPayment] = useState<PaymentMethod>('credit')
  const [cardNumber, setCardNumber] = useState('')
  const [cardName, setCardName] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  const [touched, setTouched] = useState<Partial<Record<CheckoutErrorKey, boolean>>>({})

  const deliveryRs = pre.deliveryRs ?? DELIVERY_RS_DEFAULT
  const discountRs = pre.discountRs ?? 0
  const afterDiscount = Math.max(0, subtotalRs - discountRs)
  const grandTotal = pre.grandTotal ?? (lines.length > 0 ? afterDiscount + deliveryRs : 0)

  const needsCard = payment === 'credit' || payment === 'debit'

  const checkoutFields = useMemo(
    () => ({
      firstName,
      lastName,
      address,
      district,
      phone,
      email,
      cardNumber,
      cardName,
      cardExpiry,
      cardCvv,
    }),
    [
      firstName,
      lastName,
      address,
      district,
      phone,
      email,
      cardNumber,
      cardName,
      cardExpiry,
      cardCvv,
    ],
  )

  const errors = useMemo(
    () => computeCheckoutErrors(checkoutFields, needsCard),
    [checkoutFields, needsCard],
  )
  const canPlaceOrder = Object.keys(errors).length === 0 && !submitting

  if (lines.length === 0) {
    return (
      <div className="fs-flow">
        <div className="fs-flow__inner">
          <nav className="fs-breadcrumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span className="fs-breadcrumbs__sep">/</span>
            <Link to="/fertilizer-store/cart">Shopping Cart</Link>
          </nav>
          <p className="fs-empty">Your cart is empty.</p>
          <Link className="fs-link" to="/products-store">
            Go to store
          </Link>
        </div>
      </div>
    )
  }

  async function placeOrder() {
    if (submitting) return
    setOrderError(null)
    setTouched({
      firstName: true,
      lastName: true,
      address: true,
      district: true,
      phone: true,
      email: true,
      ...(needsCard
        ? {
            cardName: true,
            cardExpiry: true,
            cardCvv: true,
          }
        : {}),
    })
    if (Object.keys(errors).length > 0) {
      setOrderError('Please fix the highlighted fields.')
      return
    }
    setSubmitting(true)

    const paymentLabel =
      payment === 'credit'
        ? 'Credit card'
        : payment === 'debit'
          ? 'Debit card'
          : 'Cash on delivery'

    try {
      const payload = {
        lines: lines.map((l) => ({ productId: l.productId, qtyUnits: l.qtyUnits })),
        shipping: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          address: address.trim(),
          address2: address2.trim(),
          district,
          postal: postal.trim(),
          country,
        },
        payment: {
          label: paymentLabel,
          cardMasked: needsCard ? maskCard(cardNumber) : undefined,
          nameOnCard: needsCard ? cardName.trim() : undefined,
        },
      }

      const res = await fetch(apiUrl('/api/agri/orders'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; order?: any }
        | null

      if (!res.ok || !data?.order) {
        setOrderError(data?.message ?? 'Could not place order. Try again.')
        setSubmitting(false)
        return
      }

      const o = data.order as {
        orderCode: string
        orderDate: string
        lines: { name: string; qtyUnits: number; unitLabel: string; lineTotal: number; categoryLabel: string }[]
        shipping: any
        payment: any
        subtotal: number
        shippingCost: number
        discount: number
        total: number
      }

      clearCart()

      navigate('/products-store/order-confirmation', {
        replace: true,
        state: {
          orderId: o.orderCode,
          orderDate: o.orderDate,
          lines: o.lines,
          shipping: o.shipping,
          payment: o.payment,
          subtotal: o.subtotal,
          shippingCost: o.shippingCost,
          discount: o.discount,
          total: o.total,
        },
      })
    } catch {
      setOrderError('Network error. Check that the server is running.')
      setSubmitting(false)
    }
  }

  return (
    <div className="fs-flow">
      <div className="fs-flow__inner">
        <nav className="fs-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span className="fs-breadcrumbs__sep" aria-hidden>
            /
          </span>
          <Link to="/fertilizer-store/cart">Shopping Cart</Link>
          <span className="fs-breadcrumbs__sep" aria-hidden>
            /
          </span>
          <span className="fs-breadcrumbs__current">Checkout</span>
        </nav>

        <h1 className="fs-flow__title">Checkout</h1>

        <div className="fs-checkoutGrid">
          <div className="fs-checkoutMain">
            <section className="fs-panel fs-panel--lift">
              <h2 className="fs-panel__heading">Shipping information</h2>

              <div className="fs-fieldRow">
                <div className="fs-field">
                  <label htmlFor="co-first">First name *</label>
                  <input
                    id="co-first"
                    value={firstName}
                    onBlur={() => setTouched((t) => ({ ...t, firstName: true }))}
                    onChange={(e) => setFirstName(e.target.value)}
                    autoComplete="given-name"
                    placeholder="e.g. Nimal"
                    aria-invalid={Boolean(touched.firstName && errors.firstName)}
                    aria-describedby={
                      touched.firstName && errors.firstName ? 'co-first-err' : undefined
                    }
                  />
                  {touched.firstName && errors.firstName ? (
                    <p className="fs-fieldError" id="co-first-err" role="alert">
                      {errors.firstName}
                    </p>
                  ) : null}
                </div>
                <div className="fs-field">
                  <label htmlFor="co-last">Last name *</label>
                  <input
                    id="co-last"
                    value={lastName}
                    onBlur={() => setTouched((t) => ({ ...t, lastName: true }))}
                    onChange={(e) => setLastName(e.target.value)}
                    autoComplete="family-name"
                    placeholder="e.g. Perera"
                    aria-invalid={Boolean(touched.lastName && errors.lastName)}
                    aria-describedby={
                      touched.lastName && errors.lastName ? 'co-last-err' : undefined
                    }
                  />
                  {touched.lastName && errors.lastName ? (
                    <p className="fs-fieldError" id="co-last-err" role="alert">
                      {errors.lastName}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="fs-field">
                <label htmlFor="co-address">Address *</label>
                <input
                  id="co-address"
                  value={address}
                  onBlur={() => setTouched((t) => ({ ...t, address: true }))}
                  onChange={(e) => setAddress(e.target.value)}
                  autoComplete="street-address"
                  placeholder="Street, lane, or GN division"
                  aria-invalid={Boolean(touched.address && errors.address)}
                  aria-describedby={touched.address && errors.address ? 'co-address-err' : undefined}
                />
                {touched.address && errors.address ? (
                  <p className="fs-fieldError" id="co-address-err" role="alert">
                    {errors.address}
                  </p>
                ) : null}
              </div>

              <div className="fs-field">
                <label htmlFor="co-address2">Address line 2 (optional)</label>
                <input
                  id="co-address2"
                  value={address2}
                  onChange={(e) => setAddress2(e.target.value)}
                  placeholder="Apartment, landmark, etc."
                />
              </div>

              <div className="fs-fieldRow fs-fieldRow--3">
                <div className="fs-field">
                  <label htmlFor="co-country">Country</label>
                  <input id="co-country" value={country} readOnly className="fs-inputMuted" />
                </div>
                <div className="fs-field">
                  <label htmlFor="co-district">District *</label>
                  <select
                    id="co-district"
                    value={district}
                    onBlur={() => setTouched((t) => ({ ...t, district: true }))}
                    onChange={(e) => setDistrict(e.target.value)}
                    aria-invalid={Boolean(touched.district && errors.district)}
                    aria-describedby={
                      touched.district && errors.district ? 'co-district-err' : undefined
                    }
                  >
                    <option value="">Select district</option>
                    {SRI_LANKA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  {touched.district && errors.district ? (
                    <p className="fs-fieldError" id="co-district-err" role="alert">
                      {errors.district}
                    </p>
                  ) : null}
                </div>
                <div className="fs-field">
                  <label htmlFor="co-postal">Postal code</label>
                  <input
                    id="co-postal"
                    value={postal}
                    onChange={(e) => setPostal(e.target.value)}
                    placeholder="e.g. 00100"
                    autoComplete="postal-code"
                  />
                </div>
              </div>

              <div className="fs-fieldRow">
                <div className="fs-field">
                  <label htmlFor="co-phone">Phone *</label>
                  <input
                    id="co-phone"
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                    onChange={(e) => setPhone(e.target.value)}
                    autoComplete="tel"
                    placeholder="07X XXX XXXX"
                    aria-invalid={Boolean(touched.phone && errors.phone)}
                    aria-describedby={touched.phone && errors.phone ? 'co-phone-err' : undefined}
                  />
                  {touched.phone && errors.phone ? (
                    <p className="fs-fieldError" id="co-phone-err" role="alert">
                      {errors.phone}
                    </p>
                  ) : null}
                </div>
                <div className="fs-field">
                  <label htmlFor="co-email">Email *</label>
                  <input
                    id="co-email"
                    type="email"
                    inputMode="email"
                    value={email}
                    onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    aria-invalid={Boolean(touched.email && errors.email)}
                    aria-describedby={touched.email && errors.email ? 'co-email-err' : undefined}
                  />
                  {touched.email && errors.email ? (
                    <p className="fs-fieldError" id="co-email-err" role="alert">
                      {errors.email}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section className="fs-panel fs-panel--lift">
              <h2 className="fs-panel__heading">Payment method</h2>

              <div className="fs-payOptions">
                <label className="fs-payOption">
                  <input
                    type="radio"
                    name="pay"
                    checked={payment === 'credit'}
                    onChange={() => setPayment('credit')}
                  />
                  Credit card
                </label>
                <label className="fs-payOption">
                  <input
                    type="radio"
                    name="pay"
                    checked={payment === 'debit'}
                    onChange={() => setPayment('debit')}
                  />
                  Debit card
                </label>
                <label className="fs-payOption">
                  <input
                    type="radio"
                    name="pay"
                    checked={payment === 'cod'}
                    onChange={() => setPayment('cod')}
                  />
                  Cash on delivery
                </label>
              </div>

              {needsCard ? (
                <div className="fs-cardFields">
                  <div className="fs-fieldRow">
                    <div className="fs-field">
                      <label htmlFor="co-cardname">Name on card</label>
                      <input
                        id="co-cardname"
                        value={cardName}
                        onBlur={() => setTouched((t) => ({ ...t, cardName: true }))}
                        onChange={(e) => setCardName(e.target.value)}
                        autoComplete="cc-name"
                        aria-invalid={Boolean(touched.cardName && errors.cardName)}
                        aria-describedby={
                          touched.cardName && errors.cardName ? 'co-cardname-err' : undefined
                        }
                      />
                      <p className="fs-fieldHint">Full name as displayed on card.</p>
                      {touched.cardName && errors.cardName ? (
                        <p className="fs-fieldError" id="co-cardname-err" role="alert">
                          {errors.cardName}
                        </p>
                      ) : null}
                    </div>
                    <div className="fs-field">
                      <label htmlFor="co-card">Credit card number</label>
                      <input
                        id="co-card"
                        inputMode="numeric"
                        autoComplete="cc-number"
                        placeholder="0000 0000 0000 0000"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="fs-fieldRow">
                    <div className="fs-field">
                      <label htmlFor="co-exp">Expiration (MM/YY)</label>
                      <input
                        id="co-exp"
                        placeholder="MM/YY"
                        value={cardExpiry}
                        onBlur={() => setTouched((t) => ({ ...t, cardExpiry: true }))}
                        onChange={(e) => setCardExpiry(e.target.value)}
                        autoComplete="cc-exp"
                        aria-invalid={Boolean(touched.cardExpiry && errors.cardExpiry)}
                        aria-describedby={
                          touched.cardExpiry && errors.cardExpiry ? 'co-exp-err' : undefined
                        }
                      />
                      {touched.cardExpiry && errors.cardExpiry ? (
                        <p className="fs-fieldError" id="co-exp-err" role="alert">
                          {errors.cardExpiry}
                        </p>
                      ) : null}
                    </div>
                    <div className="fs-field">
                      <label htmlFor="co-cvv">CVV</label>
                      <input
                        id="co-cvv"
                        inputMode="numeric"
                        maxLength={3}
                        value={cardCvv}
                        onBlur={() => setTouched((t) => ({ ...t, cardCvv: true }))}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        autoComplete="cc-csc"
                        aria-invalid={Boolean(touched.cardCvv && errors.cardCvv)}
                        aria-describedby={touched.cardCvv && errors.cardCvv ? 'co-cvv-err' : undefined}
                      />
                      {touched.cardCvv && errors.cardCvv ? (
                        <p className="fs-fieldError" id="co-cvv-err" role="alert">
                          {errors.cardCvv}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <p className="fs-fieldHint fs-fieldHint--warn">
                    Demo checkout — do not enter real card details.
                  </p>
                </div>
              ) : null}

              {orderError ? (
                <p className="fs-orderError" role="alert">
                  {orderError}
                </p>
              ) : null}

              <button
                type="button"
                className="fs-btn-primaryWide fs-btn-checkout"
                disabled={!canPlaceOrder}
                onClick={() => void placeOrder()}
              >
                {submitting ? 'Placing order…' : 'Place Order'}
              </button>
            </section>
          </div>

          <aside className="fs-checkoutAside">
            <div className="fs-panel fs-panel--lift">
              <h2 className="fs-orderSummary__title">Order summary</h2>

              <ul className="fs-summaryLines">
                {lines.map((line) => {
                  const p = getById(line.productId)
                  if (!p) return null
                  const lineTot = Math.round(line.qtyUnits * p.pricePerUnit * 100) / 100
                  return (
                    <li key={line.productId} className="fs-summaryLines__item">
                      <span>
                        {p.name}{' '}
                        <span className="fs-summaryLines__qty">
                          × {line.qtyUnits} {p.unitLabel}
                        </span>
                      </span>
                      <span>{formatRs(lineTot)}</span>
                    </li>
                  )
                })}
              </ul>

              <div className="fs-summaryRow">
                <span>Subtotal</span>
                <span>{formatRs(subtotalRs)}</span>
              </div>
              <div className="fs-summaryRow">
                <span>Shipping</span>
                <span>{formatRs(deliveryRs)}</span>
              </div>

              {discountRs > 0 ? (
                <div className="fs-summaryRow">
                  <span>Discount</span>
                  <span>−{formatRs(discountRs)}</span>
                </div>
              ) : null}

              <div className="fs-summaryRow fs-summaryRow--total">
                <span>Total</span>
                <span>{formatRs(grandTotal)}</span>
              </div>
            </div>

            <div className="fs-panel fs-panel--lift fs-secureCard">
              <div className="fs-secureCard__icon" aria-hidden>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <p className="fs-secureCard__text">
                <strong>Secure checkout</strong> — your payment details are transmitted over an encrypted
                connection (demo).
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}

