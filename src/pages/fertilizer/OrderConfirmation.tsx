import { Link, useLocation } from 'react-router-dom'
import './fertilizerStore.css'

type OrderLine = {
  name: string
  qtyKg: number
  lineTotal: number
  categoryLabel: string
}

type ConfirmState = {
  orderId?: string
  orderDate?: string
  lines?: OrderLine[]
  shipping?: {
    firstName: string
    lastName: string
    phone: string
    email: string
    address: string
    address2: string
    district: string
    postal: string
    country: string
  }
  payment?: {
    label: string
    cardMasked?: string
    nameOnCard?: string
  }
  subtotal?: number
  shippingCost?: number
  discount?: number
  total?: number
}

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

function formatDate(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-LK', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return iso
  }
}

export default function OrderConfirmation() {
  const { state } = useLocation()
  const s = (state as ConfirmState | null) ?? {}

  if (!s.orderId) {
    return (
      <div className="fs-flow">
        <div className="fs-flow__inner">
          <div className="fs-panel fs-panel--lift fs-confirmEmpty">
            <p className="fs-empty">No order information here.</p>
            <Link className="fs-btn-primaryWide fs-btn-pill" to="/fertilizer-store">
              Continue shopping
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const ship = s.shipping
  const pay = s.payment

  return (
    <div className="fs-flow">
      <div className="fs-flow__inner fs-confirmPage">
        <div className="fs-confirmHero">
          <div className="fs-confirmHero__icon" aria-hidden>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path
                d="M20 6L9 17l-5-5"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h1 className="fs-confirmHero__title">Thank You for Your Order!</h1>
          <p className="fs-confirmHero__lead">
            Your order has been placed successfully and is being processed.
          </p>
        </div>

        <div className="fs-panel fs-panel--lift fs-confirmCard">
          <div className="fs-confirmMeta">
            <div>
              <span className="fs-confirmMeta__label">Order number</span>
              <span className="fs-confirmMeta__value">#{s.orderId}</span>
            </div>
            <div>
              <span className="fs-confirmMeta__label">Order date</span>
              <span className="fs-confirmMeta__value">{formatDate(s.orderDate)}</span>
            </div>
          </div>

          <h2 className="fs-confirmSectionTitle">Order items</h2>
          <ul className="fs-confirmItems">
            {(s.lines ?? []).map((row) => (
              <li key={`${row.name}-${row.qtyKg}`} className="fs-confirmItems__row">
                <div>
                  <span className="fs-confirmItems__name">{row.name}</span>
                  <span className="fs-confirmItems__qty">Qty: {row.qtyKg} kg</span>
                </div>
                <span className="fs-confirmItems__price">{formatRs(row.lineTotal)}</span>
              </li>
            ))}
          </ul>

          <div className="fs-confirmTwoCol">
            <div>
              <h3 className="fs-confirmBlockTitle">Shipping address</h3>
              {ship ? (
                <address className="fs-confirmAddress">
                  {ship.firstName} {ship.lastName}
                  <br />
                  {ship.address}
                  {ship.address2 ? (
                    <>
                      <br />
                      {ship.address2}
                    </>
                  ) : null}
                  <br />
                  {ship.district}
                  {ship.postal ? `, ${ship.postal}` : ''}
                  <br />
                  {ship.country}
                  <br />
                  <span className="fs-confirmAddress__muted">{ship.phone}</span>
                  <br />
                  <span className="fs-confirmAddress__muted">{ship.email}</span>
                </address>
              ) : (
                <p className="fs-muted">—</p>
              )}
            </div>
            <div>
              <h3 className="fs-confirmBlockTitle">Payment information</h3>
              {pay ? (
                <div className="fs-confirmPay">
                  <p className="fs-confirmPay__method">{pay.label.toLowerCase()}</p>
                  {pay.cardMasked ? (
                    <p className="fs-confirmPay__card">{pay.cardMasked}</p>
                  ) : null}
                  {pay.nameOnCard ? (
                    <p className="fs-confirmPay__name">{pay.nameOnCard}</p>
                  ) : null}
                  {pay.label === 'Cash on delivery' ? (
                    <p className="fs-muted">Pay when your order arrives.</p>
                  ) : null}
                </div>
              ) : (
                <p className="fs-muted">—</p>
              )}
            </div>
          </div>

          <div className="fs-confirmTotals">
            <div className="fs-summaryRow">
              <span>Subtotal</span>
              <span>{formatRs(s.subtotal ?? 0)}</span>
            </div>
            <div className="fs-summaryRow">
              <span>Shipping</span>
              <span>{formatRs(s.shippingCost ?? 0)}</span>
            </div>
            {(s.discount ?? 0) > 0 ? (
              <div className="fs-summaryRow">
                <span>Discount</span>
                <span>−{formatRs(s.discount ?? 0)}</span>
              </div>
            ) : null}
            <div className="fs-summaryRow fs-summaryRow--total">
              <span>Total</span>
              <span>{formatRs(s.total ?? 0)}</span>
            </div>
          </div>

          <div className="fs-confirmActions">
            <Link
              className="fs-link"
              to={`/fertilizer-store/orders/${encodeURIComponent(s.orderId)}`}
              style={{ display: 'block', marginBottom: '0.75rem' }}
            >
              Track this order
            </Link>
            <Link className="fs-btn-primaryWide fs-btn-pill" to="/fertilizer-store">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
