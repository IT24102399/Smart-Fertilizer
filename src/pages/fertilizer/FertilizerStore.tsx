import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  FERTILIZER_PRODUCTS,
  type FertilizerCategory,
  type FertilizerProduct,
} from '../../data/fertilizerProducts'
import { useCart } from '../../context/CartContext'
import { ProductFertilizerImage } from './ProductFertilizerImage'
import './fertilizerStore.css'

type SortKey = 'name' | 'price-asc' | 'price-desc'

const categoryLabels: Record<FertilizerCategory | 'all', string> = {
  all: 'All Categories',
  nitrogen: 'Nitrogen',
  phosphorus: 'Phosphorus',
  potassium: 'Potassium',
}

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

function fertilizerLineTotal(qtyKg: number, pricePerKg: number): number {
  return Math.round(qtyKg * pricePerKg * 100) / 100
}

export default function FertilizerStore() {
  const { addToCart, canUseCart, stockByProductId } = useCart()
  const navigate = useNavigate()
  const location = useLocation()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<FertilizerCategory | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [qtyById, setQtyById] = useState<Record<string, number>>(() =>
    Object.fromEntries(FERTILIZER_PRODUCTS.map((p) => [p.id, 1])),
  )

  const filtered = useMemo(() => {
    let list: FertilizerProduct[] = [...FERTILIZER_PRODUCTS]
    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.shortDescription.toLowerCase().includes(q),
      )
    }
    if (category !== 'all') {
      list = list.filter((p) => p.category === category)
    }
    list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'price-asc') return a.pricePerKg - b.pricePerKg
      return b.pricePerKg - a.pricePerKg
    })
    return list
  }, [search, category, sort])

  return (
    <div className="fs-page">
      <header className="fs-hero">
        <div className="fs-hero__titleRow">
          <h1 className="fs-hero__title fs-hero__title--pillUnderline">
            Paddy Fertilizers for Sri Lanka
          </h1>
        </div>
        <p className="fs-hero__subtitle">Essential fertilizers for optimal rice.</p>
        <div className="fs-hero__cta">
          <Link to="/recommendation" className="fs-hero__recBtn">
            Get fertilizer recommendation
          </Link>
        </div>
      </header>

      <div className="fs-toolbar">
        <input
          type="search"
          className="fs-search"
          placeholder="Search products..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search products"
        />
        <select
          className="fs-select"
          value={category}
          onChange={(e) => setCategory(e.target.value as FertilizerCategory | 'all')}
          aria-label="Filter by category"
        >
          {(Object.keys(categoryLabels) as (FertilizerCategory | 'all')[]).map((key) => (
            <option key={key} value={key}>
              {categoryLabels[key]}
            </option>
          ))}
        </select>
        <select
          className="fs-select"
          value={sort}
          onChange={(e) => setSort(e.target.value as SortKey)}
          aria-label="Sort products"
        >
          <option value="name">Sort by name</option>
          <option value="price-asc">Price: low to high (per kg)</option>
          <option value="price-desc">Price: high to low (per kg)</option>
        </select>
      </div>

      <div className="fs-grid">
        {filtered.map((p) => {
          const qty = qtyById[p.id] ?? 1
          const stockQty = stockByProductId[p.id]
          const outOfStock = typeof stockQty === 'number' && stockQty < 0.5
          const lineTotal = fertilizerLineTotal(qty, p.pricePerKg)
          return (
            <article key={p.id} className="fs-card">
              <ProductFertilizerImage product={p} variant="card" />
              <h2 className="fs-card__title">{p.name}</h2>
              <p className="fs-card__desc">{p.shortDescription}</p>
              <div>
                <span className="fs-price">{formatRs(lineTotal)}</span>
                <span className="fs-priceUnit"> — {formatRs(p.pricePerKg)} per kg</span>
              </div>
              <div className="fs-qtyRow">
                <label htmlFor={`qty-${p.id}`}>Amount (kg)</label>
                <input
                  id={`qty-${p.id}`}
                  className="fs-qtyInput"
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={qty}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setQtyById((prev) => ({
                      ...prev,
                      [p.id]: Number.isFinite(v) && v > 0 ? v : 1,
                    }))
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
                  addToCart(p.id, qty)
                }}
              >
                Add to cart
              </button>
              <Link className="fs-link" to={`/fertilizer-store/product/${p.slug}`}>
                View details
              </Link>
            </article>
          )
        })}
      </div>

      {filtered.length === 0 ? (
        <p className="fs-empty">No products match your filters.</p>
      ) : null}
    </div>
  )
}
