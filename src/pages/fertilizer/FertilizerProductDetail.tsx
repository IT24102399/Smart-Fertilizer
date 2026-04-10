import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { getProductBySlug } from '../../data/fertilizerProducts'
import { useCart } from '../../context/CartContext'
import { ProductFertilizerImage } from './ProductFertilizerImage'
import './fertilizerStore.css'

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

function fertilizerLineTotal(qtyKg: number, pricePerKg: number): number {
  return Math.round(qtyKg * pricePerKg * 100) / 100
}

export default function FertilizerProductDetail() {
  const { slug } = useParams<{ slug: string }>()
  const product = slug ? getProductBySlug(slug) : undefined
  const { addToCart, canUseCart, stockByProductId } = useCart()
  const navigate = useNavigate()
  const location = useLocation()
  const [qty, setQty] = useState(1)

  if (!product) {
    return (
      <div className="fs-page">
        <p className="fs-empty">Product not found.</p>
        <Link className="fs-link" to="/fertilizer-store">
          ← Back to store
        </Link>
      </div>
    )
  }

  const lineTotal = fertilizerLineTotal(qty, product.pricePerKg)
  const stockQty = stockByProductId[product.id]
  const outOfStock = typeof stockQty === 'number' && stockQty < 0.5

  return (
    <div className="fs-page fs-detail">
      <div className="fs-detail__card">
        <ProductFertilizerImage product={product} variant="detail" />
        <h1 className="fs-detail__title">{product.name}</h1>
        <div className="fs-detail__priceBlock">
          <span className="fs-price">{formatRs(lineTotal)}</span>
          <span className="fs-priceUnit"> — {formatRs(product.pricePerKg)} per kg</span>
        </div>
        <p className="fs-detail__meta">{product.nutrientSummary}</p>

        <div className="fs-detail__section">
          <h3>About this product</h3>
          <p>{product.shortDescription}</p>
        </div>

        <div className="fs-detail__section">
          <h3>Key benefits</h3>
          <ul>
            {product.benefits.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>

        <div className="fs-detail__section">
          <h3>Application &amp; usage</h3>
          <p>{product.application}</p>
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
              min={0.5}
              step={0.5}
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
          <Link className="fs-link" to="/fertilizer-store/cart" style={{ width: '100%', marginTop: '0.25rem' }}>
            View cart
          </Link>
        </div>

        <p style={{ textAlign: 'center', marginTop: '1rem' }}>
          <Link className="fs-link" to="/fertilizer-store">
            ← All fertilizers
          </Link>
        </p>
      </div>
    </div>
  )
}
