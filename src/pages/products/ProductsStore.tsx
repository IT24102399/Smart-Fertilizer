import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import type { AgriCategory, AgriProduct } from '../../data/agriProducts'
import { useAgriCart } from '../../context/AgriCartContext'
import { useAgriCatalog } from '../../context/AgriCatalogContext'
import { ProductAgriImage } from './ProductAgriImage'

import '../../pages/fertilizer/fertilizerStore.css'

type SortKey = 'name' | 'price-asc' | 'price-desc'

const categoryLabels: Record<AgriCategory | 'all', string> = {
  all: 'All Categories',
  'paddy-seeds': 'Paddy Seeds',
  'agri-tools': 'Agricultural Tools',
}

function formatRs(n: number) {
  return `Rs. ${n.toFixed(2)}`
}

export default function ProductsStore() {
  const { addToCart, canUseCart, lineCount, totalUnits, stockByProductId } = useAgriCart()
  const { products } = useAgriCatalog()
  const navigate = useNavigate()
  const location = useLocation()

  const [search, setSearch] = useState('')
  const [category, setCategory] = useState<AgriCategory | 'all'>('all')
  const [sort, setSort] = useState<SortKey>('name')

  const [qtyById, setQtyById] = useState<Record<string, number>>({})

  useEffect(() => {
    setQtyById((prev) => {
      const next = { ...prev }
      for (const p of products) {
        if (next[p.id] === undefined) next[p.id] = 1
      }
      return next
    })
  }, [products])

  const filtered = useMemo(() => {
    let list: AgriProduct[] = [...products]

    const q = search.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) || p.shortDescription.toLowerCase().includes(q),
      )
    }

    if (category !== 'all') {
      list = list.filter((p) => p.category === category)
    }

    list.sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      if (sort === 'price-asc') return a.pricePerUnit - b.pricePerUnit
      return b.pricePerUnit - a.pricePerUnit
    })

    return list
  }, [products, search, category, sort])

  return (
    <div className="fs-page">
      <header className="fs-hero">
        <div className="fs-hero__titleRow">
          <h1 className="fs-hero__title fs-hero__title--pillUnderline">Paddy Seeds & Agri Tools</h1>
        </div>
        <p className="fs-hero__subtitle">Choose quality seeds and helpful farm tools for your season.</p>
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
          onChange={(e) => setCategory(e.target.value as AgriCategory | 'all')}
          aria-label="Filter by category"
        >
          {(Object.keys(categoryLabels) as (AgriCategory | 'all')[]).map((key) => (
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
          <option value="price-asc">Price: low to high (per unit)</option>
          <option value="price-desc">Price: high to low (per unit)</option>
        </select>

        {canUseCart && lineCount > 0 ? (
          <Link className="fs-btn-continue" to="/fertilizer-store/cart">
            Cart ({totalUnits})
          </Link>
        ) : null}
      </div>

      <div className="fs-grid">
        {filtered.map((p) => {
          const qty = qtyById[p.id] ?? 1
          const stockQty = stockByProductId[p.id]
          const outOfStock = typeof stockQty === 'number' && stockQty < 1
          return (
            <article key={p.id} className="fs-card">
              <ProductAgriImage product={p} variant="card" />
              <h2 className="fs-card__title">{p.name}</h2>
              <p className="fs-card__desc">{p.shortDescription}</p>

              <div>
                <span className="fs-price">{formatRs(p.pricePerUnit * qty)}</span>
                <span className="fs-priceUnit"> — {formatRs(p.pricePerUnit)} per {p.unitLabel}</span>
              </div>

              <div className="fs-qtyRow">
                <label htmlFor={`qty-${p.id}`}>Quantity ({p.unitLabel})</label>
                <input
                  id={`qty-${p.id}`}
                  className="fs-qtyInput"
                  type="number"
                  min={1}
                  step={p.unitStep}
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
              <Link className="fs-link" to={`/products-store/product/${p.slug}`}>
                View details
              </Link>
            </article>
          )
        })}
      </div>

      {filtered.length === 0 ? <p className="fs-empty">No products match your filters.</p> : null}
    </div>
  )
}

