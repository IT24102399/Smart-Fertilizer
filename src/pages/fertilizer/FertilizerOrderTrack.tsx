import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { apiUrl } from '../../apiBase'
import { isFertilizerOrderCancellableStatus } from '../../utils/fertilizerOrderStatus'
import './fertilizerStore.css'

function statusLabel(s: string) {
  switch (s) {
    case 'confirmed':
      return 'Confirmed'
    case 'processing':
      return 'Confirmed'
    case 'out_for_delivery':
      return 'Out for delivery'
    case 'delivered':
      return 'Delivered'
    case 'cancelled':
      return 'Cancelled'
    default:
      return s
  }
}

function statusPillClass(s: string) {
  switch (s) {
    case 'delivered':
      return 'fs-statusPill fs-statusPill--ok'
    case 'cancelled':
      return 'fs-statusPill fs-statusPill--bad'
    case 'out_for_delivery':
      return 'fs-statusPill fs-statusPill--ship'
    default:
      return 'fs-statusPill'
  }
}

type OrderPayload = {
  id: string
  orderCode: string
  createdAt: string
  status: string
  estimatedDeliveryAt: string | null
  trackingRef: string
  subtotalRs: number
  shippingRs: number
  discountRs: number
  totalRs: number
  lines: {
    productId: string
    productName: string
    categoryLabel: string
    qtyKg: number
    pricePerKg: number
    lineTotal: number
  }[]
  shipping?: {
    firstName: string
    lastName: string
    phone: string
    email: string
    address: string
    address2?: string
    district: string
    postal?: string
    country?: string
  }
  payment?: { label: string }
  fulfillmentEvents: { at: string; status: string; message?: string }[]
  districtLogistics: {
    hubName: string
    contactPhone: string
    notes: string
    defaultLeadDays: number | null
  } | null
  canCancel?: boolean
}

export default function FertilizerOrderTrack() {
  const { orderCode } = useParams<{ orderCode: string }>()
  const [order, setOrder] = useState<OrderPayload | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [cancelErr, setCancelErr] = useState<string | null>(null)
  const [cancelling, setCancelling] = useState(false)

  useEffect(() => {
    const code = orderCode?.trim()
    if (!code) {
      setError('Missing order code.')
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(apiUrl(`/api/fertilizer/orders/by-code/${encodeURIComponent(code)}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as { order?: OrderPayload; message?: string } | null
        if (cancelled) return
        if (!res.ok || !data?.order) {
          setError(data?.message || 'Could not load this order.')
          setOrder(null)
          return
        }
        setOrder(data.order)
        setCancelErr(null)
      } catch {
        if (!cancelled) setError('Network error.')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [orderCode])

  async function cancelOrder() {
    const code = orderCode?.trim()
    if (!code || !order) return
    if (
      !window.confirm(
        'Cancel this order? You can only cancel before the order is out for delivery. This cannot be undone.',
      )
    ) {
      return
    }
    setCancelErr(null)
    setCancelling(true)
    try {
      const res = await fetch(apiUrl(`/api/fertilizer/orders/cancel-by-code/${encodeURIComponent(code)}`), {
        method: 'POST',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { order?: OrderPayload; message?: string } | null
      if (!res.ok || !data?.order) {
        setCancelErr(data?.message || 'Could not cancel order.')
        return
      }
      setOrder(data.order)
    } finally {
      setCancelling(false)
    }
  }

  const allowCancel = isFertilizerOrderCancellableStatus(order?.status)

  return (
    <div className="fs-page fs-flow">
      <div className="fs-flow__inner">
        <nav className="fs-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span className="fs-breadcrumbs__sep" aria-hidden>
            /
          </span>
          <Link to="/profile?section=orders">My dashboard</Link>
          <span className="fs-breadcrumbs__sep" aria-hidden>
            /
          </span>
          <span className="fs-breadcrumbs__current">Track order</span>
        </nav>

        <h1 className="fs-flow__title">Order tracking</h1>

        {loading ? <p className="fs-empty">Loading…</p> : null}
        {error ? <p className="fs-empty">{error}</p> : null}
        {cancelErr ? (
          <p className="fs-empty" role="alert">
            {cancelErr}
          </p>
        ) : null}

        {!loading && order ? (
          <div className="fs-track">
            <header className="fs-track__head">
              <div>
                <span className="fs-track__code">#{order.orderCode}</span>
                <span className={statusPillClass(order.status)}>{statusLabel(order.status)}</span>
              </div>
              <p className="fs-track__meta">
                Placed{' '}
                {new Date(order.createdAt).toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' })}
              </p>
              {order.estimatedDeliveryAt ? (
                <p className="fs-track__eta">
                  Estimated delivery:{' '}
                  <strong>
                    {new Date(order.estimatedDeliveryAt).toLocaleString('en-LK', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                    })}
                  </strong>
                </p>
              ) : null}
              {order.trackingRef?.trim() ? (
                <p className="fs-track__ref">
                  Reference: <strong>{order.trackingRef}</strong>
                </p>
              ) : null}
              {allowCancel ? (
                <div className="fs-track__cancelRow">
                  <button
                    type="button"
                    className="fs-btn-cancelOrder"
                    disabled={cancelling}
                    onClick={() => void cancelOrder()}
                  >
                    {cancelling ? 'Cancelling…' : 'Cancel order'}
                  </button>
                </div>
              ) : null}
              {(order.status === 'out_for_delivery' || order.status === 'delivered') ? (
                <p className="fs-track__cancelNote">
                  Online cancellation is only available before dispatch. Contact us if you need help.
                </p>
              ) : null}
            </header>

            <section className="fs-track__section">
              <h2 className="fs-panel__heading">Timeline</h2>
              <ol className="fs-track__timeline">
                {order.fulfillmentEvents.map((ev, i) => (
                  <li key={`${ev.at}-${i}`} className="fs-track__timelineItem">
                    <span className="fs-track__timelineDot" aria-hidden />
                    <div>
                      <div className="fs-track__timelineWhen">
                        {new Date(ev.at).toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' })}
                      </div>
                      <div className="fs-track__timelineStatus">{statusLabel(ev.status)}</div>
                      {ev.message ? <p className="fs-track__timelineMsg">{ev.message}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            {order.districtLogistics &&
            (order.districtLogistics.hubName ||
              order.districtLogistics.contactPhone ||
              order.districtLogistics.notes) ? (
              <section className="fs-track__section fs-panel fs-panel--lift">
                <h2 className="fs-panel__heading">Delivery area — {order.shipping?.district}</h2>
                {order.districtLogistics.hubName ? (
                  <p>
                    <strong>Hub:</strong> {order.districtLogistics.hubName}
                  </p>
                ) : null}
                {order.districtLogistics.contactPhone ? (
                  <p>
                    <strong>Contact:</strong> {order.districtLogistics.contactPhone}
                  </p>
                ) : null}
                {order.districtLogistics.notes ? (
                  <p className="fs-track__hubNotes">{order.districtLogistics.notes}</p>
                ) : null}
              </section>
            ) : null}

            <section className="fs-track__section fs-panel fs-panel--lift">
              <h2 className="fs-panel__heading">Items</h2>
              <ul className="fs-track__lines">
                {order.lines.map((l) => (
                  <li key={l.productId}>
                    <span>{l.productName}</span>
                    <span>
                      {l.qtyKg} kg · Rs. {l.lineTotal.toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="fs-track__total">
                Total <strong>Rs. {order.totalRs.toFixed(2)}</strong> (incl. delivery)
              </p>
            </section>

            <section className="fs-track__section fs-panel fs-panel--lift">
              <h2 className="fs-panel__heading">Shipping</h2>
              <p>
                {order.shipping?.firstName} {order.shipping?.lastName}
              </p>
              <p>{order.shipping?.address}</p>
              {order.shipping?.address2 ? <p>{order.shipping.address2}</p> : null}
              <p>
                {order.shipping?.district}
                {order.shipping?.postal ? ` · ${order.shipping.postal}` : ''}
              </p>
              <p>{order.shipping?.phone}</p>
            </section>

            <p>
              <Link className="fs-link" to="/profile?section=orders">
                ← Back to fertilizer orders
              </Link>
            </p>
          </div>
        ) : null}
      </div>
    </div>
  )
}
