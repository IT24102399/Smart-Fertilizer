import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import '../../pages/fertilizer/fertilizerStore.css'

import { useAgriCart } from '../../context/AgriCartContext'
import { useAgriCatalog } from '../../context/AgriCatalogContext'
import { ProductAgriImage } from './ProductAgriImage'

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

export default function ProductDetail() {
  const { slug } = useParams<{ slug: string }>()
  const { getBySlug, loading } = useAgriCatalog()
  const product = slug ? getBySlug(slug) : undefined

  const { addToCart, canUseCart, stockByProductId } = useAgriCart()
  const navigate = useNavigate()
  const location = useLocation()

  const [qty, setQty] = useState(1)

  if (!product && loading) {
    return (
      <div className="fs-page">
        <p className="fs-empty">Loading product…</p>
      </div>
    )
  }

  if (!product) {
    return (
      <div className="fs-page">
        <p className="fs-empty">Product not found.</p>
        <Link className="fs-link" to="/products-store">
          ← Back to store
        </Link>
      </div>
    )
  }

  const stockQty = stockByProductId[product.id]
  const outOfStock = typeof stockQty === 'number' && stockQty < 1

  return (
    <div className="fs-page fs-detail">
      <div className="fs-detail__card">
        <ProductAgriImage product={product} variant="detail" />

        <h1 className="fs-detail__title">{product.name}</h1>

        <div className="fs-detail__priceBlock">
          <span className="fs-price">{formatRs(product.pricePerUnit * qty)}</span>
          <span className="fs-priceUnit"> — {formatRs(product.pricePerUnit)} per {product.unitLabel}</span>
        </div>

        <p className="fs-detail__meta">{product.shortDescription}</p>

        <div className="fs-detail__section">
          <h3>Highlights</h3>
          <ul>
            {product.highlights.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>

        <div className="fs-detail__section">
          <h3>Specifications</h3>
          <dl>
            {product.specs.map((s) => (
              <div key={s.label} className="fs-specRow">
                <dt>{s.label}</dt>
                <dd>{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="fs-detail__actions">
          <div className="fs-detail__qty">
            <label htmlFor="detail-qty">Quantity</label>
            <input
              id="detail-qty"
              type="number"
              min={1}
              step={product.unitStep}
              value={qty}
              onChange={(e) => {
                const v = Number(e.target.value)
                setQty(Number.isFinite(v) && v > 0 ? v : 1)
              }}
            />
          </div>

          {outOfStock ? <p className="fs-outOfStockMsg">Out of stock</p> : null}
          <button
            type="button"
            className="fs-btn-cart"
            disabled={outOfStock}
            onClick={() => {
              if (!canUseCart) {
                navigate('/login', { state: { from: location.pathname } })
                return
              }
              if (outOfStock) return
              addToCart(product.id, qty)
            }}
          >
            Add to Cart
          </button>

          <Link
            className="fs-link"
            to="/fertilizer-store/cart"
            style={{ width: '100%', marginTop: '0.25rem' }}
          >
            View cart
          </Link>
        </div>

        <p style={{ textAlign: 'center', marginTop: '1rem' }}>
          <Link className="fs-link" to="/products-store">
            ← All products
          </Link>
        </p>
      </div>
    </div>
  )
}

