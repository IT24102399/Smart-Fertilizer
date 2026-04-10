import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAgriCart } from '../../context/AgriCartContext'
import { useAgriCatalog } from '../../context/AgriCatalogContext'
import { useCart } from '../../context/CartContext'
import { getProductById } from '../../data/fertilizerProducts'
import { ProductAgriImage } from '../products/ProductAgriImage'
import { ProductFertilizerImage } from './ProductFertilizerImage'
import './fertilizerStore.css'

const DELIVERY_RS = 350

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 6h18M8 6V4a2 2 0 012-2h4a2 2 0 012 2v2m3 0v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6h14zM10 11v6M14 11v6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export default function CartPage() {
  const navigate = useNavigate()
  const { getById: getAgriProductById } = useAgriCatalog()
  const {
    lines: fertilizerLines,
    setLineQty: setFertilizerLineQty,
    removeLine: removeFertilizerLine,
    subtotalRs: fertilizerSubtotalRs,
  } = useCart()

  const {
    lines: agriLines,
    setLineQty: setAgriLineQty,
    removeLine: removeAgriLine,
    subtotalRs: agriSubtotalRs,
  } = useAgriCart()

  const resolvedFertilizerLines = useMemo(
    () => fertilizerLines.filter((line) => getProductById(line.productId)),
    [fertilizerLines],
  )

  const resolvedAgriLines = useMemo(
    () => agriLines.filter((line) => getAgriProductById(line.productId)),
    [agriLines],
  )

  const fertilizerHasItems = resolvedFertilizerLines.length > 0
  const agriHasItems = resolvedAgriLines.length > 0

  const subtotalRs = fertilizerSubtotalRs + agriSubtotalRs
  const shippingRs = (fertilizerHasItems ? DELIVERY_RS : 0) + (agriHasItems ? DELIVERY_RS : 0)
  const totalRs = subtotalRs + shippingRs

  const cartLineCount = resolvedFertilizerLines.length + resolvedAgriLines.length

  return (
    <div className="fs-flow fs-flow--cart">
      <div className="fs-flow__inner fs-flow__inner--cart">
        <nav className="fs-breadcrumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span className="fs-breadcrumbs__sep" aria-hidden>
            /
          </span>
          <span className="fs-breadcrumbs__current">Shopping Cart</span>
        </nav>

        <h1 className="fs-flow__title">Your Shopping Cart</h1>

        {cartLineCount === 0 ? (
          <div className="fs-panel fs-panel--lift">
            <p className="fs-empty">Your cart is empty.</p>
            <div style={{ textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link className="fs-btn-primaryWide fs-btn-pill" to="/fertilizer-store">
                  Browse fertilizers
                </Link>
                <Link className="fs-btn-primaryWide fs-btn-pill" to="/products-store">
                  Browse seeds & tools
                </Link>
              </div>
            </div>
          </div>
        ) : (
          <div className="fs-cartLayout">
            <section className="fs-panel fs-panel--lift">
              <div className="fs-cartItemsHead">
                <div className="fs-cartItemsHead__left">
                  <h2 className="fs-cartItemsHead__title">Cart Items</h2>
                  <span className="fs-countBadge">{cartLineCount}</span>
                </div>
                <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <Link className="fs-btn-continue" to="/fertilizer-store">
                    <span aria-hidden>←</span> Fertilizers
                  </Link>
                  <Link className="fs-btn-continue" to="/products-store">
                    <span aria-hidden>←</span> Seeds & tools
                  </Link>
                </div>
              </div>

              {fertilizerHasItems ? (
                <>
                  <div style={{ margin: '0.5rem 0 0.5rem', fontWeight: 800, color: 'var(--green-950)' }}>
                    Fertilizers
                  </div>
                  <ul className="fs-cartItemList">
                    {resolvedFertilizerLines.map((line) => {
                      const p = getProductById(line.productId)!
                      const sub = Math.round(line.qtyKg * p.pricePerKg * 100) / 100
                      return (
                        <li key={line.productId} className="fs-cartItemRow">
                          <div className="fs-cartItemThumb">
                            <ProductFertilizerImage product={p} variant="cart" />
                          </div>
                          <div className="fs-cartItemBody">
                            <div className="fs-cartItemTitleRow">
                              <h3 className="fs-cartItemName">{p.name}</h3>
                              <button
                                type="button"
                                className="fs-cartItemRemove"
                                aria-label={`Remove ${p.name} from cart`}
                                onClick={() => removeFertilizerLine(line.productId)}
                              >
                                <TrashIcon />
                              </button>
                            </div>
                            <p className="fs-cartItemCat">{p.categoryLabel}</p>
                            <span className="fs-tag fs-tag--fert">Fertilizer</span>
                            <div className="fs-cartItemMid">
                              <div className="fs-qtyStepper">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() =>
                                    setFertilizerLineQty(line.productId, Math.max(0.5, line.qtyKg - 0.5))
                                  }
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min={0.5}
                                  step={0.5}
                                  value={line.qtyKg}
                                  onChange={(e) => {
                                    const v = Number(e.target.value)
                                    if (Number.isFinite(v) && v > 0) setFertilizerLineQty(line.productId, v)
                                  }}
                                  aria-label={`Kilograms of ${p.name}`}
                                />
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() => setFertilizerLineQty(line.productId, line.qtyKg + 0.5)}
                                >
                                  +
                                </button>
                              </div>
                              <div className="fs-cartItemPrices">
                                <span className="fs-cartItemLineTotal">{formatRs(sub)}</span>
                                <span className="fs-cartItemUnit">
                                  {formatRs(p.pricePerKg)} per kg
                                </span>
                              </div>
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : null}

              {agriHasItems ? (
                <>
                  <div style={{ margin: '0.75rem 0 0.5rem', fontWeight: 800, color: 'var(--green-950)' }}>
                    Seeds & Tools
                  </div>
                  <ul className="fs-cartItemList">
                    {resolvedAgriLines.map((line) => {
                      const p = getAgriProductById(line.productId)!
                      const step = p.unitStep ?? 1
                      const lineTot = Math.round(line.qtyUnits * p.pricePerUnit * 100) / 100

                      return (
                        <li key={line.productId} className="fs-cartItemRow">
                          <div className="fs-cartItemThumb">
                            <ProductAgriImage product={p} variant="cart" />
                          </div>
                          <div className="fs-cartItemBody">
                            <div className="fs-cartItemTitleRow">
                              <h3 className="fs-cartItemName">{p.name}</h3>
                              <button
                                type="button"
                                className="fs-cartItemRemove"
                                aria-label={`Remove ${p.name} from cart`}
                                onClick={() => removeAgriLine(line.productId)}
                              >
                                <TrashIcon />
                              </button>
                            </div>
                            <p className="fs-cartItemCat">{p.categoryLabel}</p>
                            <span className="fs-tag">{p.unitLabel}</span>
                            <div className="fs-cartItemMid">
                              <div className="fs-qtyStepper">
                                <button
                                  type="button"
                                  aria-label="Decrease quantity"
                                  onClick={() => setAgriLineQty(line.productId, Math.max(step, line.qtyUnits - step))}
                                >
                                  −
                                </button>
                                <input
                                  type="number"
                                  min={1}
                                  step={step}
                                  value={line.qtyUnits}
                                  onChange={(e) => {
                                    const v = Number(e.target.value)
                                    if (Number.isFinite(v) && v >= 1) setAgriLineQty(line.productId, v)
                                  }}
                                  aria-label={`Quantity of ${p.name}`}
                                />
                                <button
                                  type="button"
                                  aria-label="Increase quantity"
                                  onClick={() => setAgriLineQty(line.productId, line.qtyUnits + step)}
                                >
                                  +
                                </button>
                              </div>
                              <div className="fs-cartItemPrices">
                                <span className="fs-cartItemLineTotal">{formatRs(lineTot)}</span>
                                <span className="fs-cartItemUnit">
                                  {formatRs(p.pricePerUnit)} per {p.unitLabel}
                                </span>
                              </div>
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              ) : null}
            </section>

            <aside className="fs-orderSummary fs-panel fs-panel--lift">
              <h2 className="fs-orderSummary__title">Order Summary</h2>

              <div className="fs-summaryRow">
                <span>Subtotal</span>
                <span>{formatRs(subtotalRs)}</span>
              </div>
              <div className="fs-summaryRow">
                <span>Shipping</span>
                <span>{formatRs(DELIVERY_RS)}</span>
              </div>
              <div className="fs-summaryRow fs-summaryRow--total">
                <span>Total</span>
                <span>{formatRs(totalRs)}</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {fertilizerHasItems ? (
                  <button
                    type="button"
                    className="fs-btn-primaryWide fs-btn-checkout"
                    onClick={() =>
                      navigate('/fertilizer-store/checkout', {
                        state: {
                          district: '',
                          deliveryRs: DELIVERY_RS,
                          discountRs: 0,
                          coupon: null,
                          grandTotal: fertilizerSubtotalRs + DELIVERY_RS,
                        },
                      })
                    }
                  >
                    Checkout Fertilizers
                  </button>
                ) : null}

                {agriHasItems ? (
                  <button
                    type="button"
                    className="fs-btn-primaryWide fs-btn-checkout"
                    onClick={() =>
                      navigate('/products-store/checkout', {
                        state: {
                          district: '',
                          deliveryRs: DELIVERY_RS,
                          discountRs: 0,
                          coupon: null,
                          grandTotal: agriSubtotalRs + DELIVERY_RS,
                        },
                      })
                    }
                  >
                    Checkout Seeds & Tools
                  </button>
                ) : null}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}
