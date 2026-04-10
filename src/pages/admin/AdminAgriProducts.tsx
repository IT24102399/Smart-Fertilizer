import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import { SRI_LANKA_DISTRICTS } from '../../data/sriLankaDistricts'
import { useAgriCatalog } from '../../context/AgriCatalogContext'

const STATUSES = ['confirmed', 'out_for_delivery', 'delivered', 'cancelled'] as const

const NEXT_STATUS: Record<string, string[]> = {
  confirmed: ['out_for_delivery', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}

function statusLabel(s: string) {
  switch (s) {
    case 'confirmed':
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

function statusPillClass(raw: string) {
  switch (raw) {
    case 'confirmed':
      return 'services-request__statusBadge--pending'
    case 'out_for_delivery':
      return 'services-request__statusBadge--assigned'
    case 'delivered':
      return 'services-request__statusBadge--completed'
    case 'cancelled':
      return 'services-request__statusBadge--cancelled'
    default:
      return 'services-request__statusBadge--pending'
  }
}

function toDatetimeLocalValue(iso: string | null) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (!Number.isFinite(d.getTime())) return ''
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
      d.getMinutes(),
    )}`
  } catch {
    return ''
  }
}

function fromDatetimeLocalValue(v: string): string | null {
  if (!v.trim()) return null
  const d = new Date(v)
  if (!Number.isFinite(d.getTime())) return null
  return d.toISOString()
}

function OrderStatusStepper({ status }: { status: string }) {
  const s = status
  const steps = [
    { key: 'confirmed', label: 'Confirmed' },
    { key: 'out_for_delivery', label: 'Out for delivery' },
    { key: 'delivered', label: 'Delivered' },
  ] as const

  if (s === 'cancelled') {
    return (
      <div className="admin-fert-stepper admin-fert-stepper--cancelled">
        <span className="admin-fert-stepper__cancelBadge">Order cancelled</span>
        <p className="admin-fert-stepper__cancelNote">No further delivery steps apply.</p>
      </div>
    )
  }

  const idx = steps.findIndex((x) => x.key === s)
  const activeIdx = idx >= 0 ? idx : 0

  return (
    <div className="admin-fert-stepper" aria-label="Delivery progress">
      <ol className="admin-fert-stepper__track">
        {steps.map((step, i) => {
          const done = activeIdx > i
          const current = activeIdx === i
          return (
            <li
              key={step.key}
              className={`admin-fert-stepper__step${done ? ' admin-fert-stepper__step--done' : ''}${
                current ? ' admin-fert-stepper__step--current' : ''
              }`}
            >
              <span className="admin-fert-stepper__dot" aria-hidden>
                {done ? '✓' : i + 1}
              </span>
              <span className="admin-fert-stepper__label">{step.label}</span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

type OrderLine = {
  productId: string
  productName: string
  categoryLabel: string
  qtyUnits: number
  pricePerUnit: number
  lineTotal: number
}

type OrderListRow = {
  id: string
  orderCode: string
  createdAt: string
  status: string
  totalRs: number
  shipping?: { district?: string; firstName?: string; lastName?: string; email?: string; phone?: string }
  user?: { id: string; name: string; email: string; phone?: string } | null
}

type OrderDetail = {
  id: string
  orderCode: string
  createdAt: string
  updatedAt: string
  status: string
  estimatedDeliveryAt: string | null
  trackingRef: string
  adminInternalNote: string
  subtotalRs: number
  shippingRs: number
  discountRs: number
  totalRs: number
  lines: OrderLine[]
  shipping?: {
    firstName?: string
    lastName?: string
    phone?: string
    email?: string
    address?: string
    address2?: string
    district?: string
    postal?: string
    country?: string
  }
  payment?: { label?: string }
  fulfillmentEvents: { at: string; status: string; message?: string }[]
  user?: { id: string; name: string; email: string; phone?: string } | null
}

type CatalogRow = {
  productId: string
  slug: string
  name: string
  shortDescription: string
  category: 'paddy-seeds' | 'agri-tools'
  categoryLabel: string
  unitLabel: string
  unitStep: number
  pricePerUnit: number
  imageSrc: string
  specs: { label: string; value: string }[]
  highlights: string[]
  active: boolean
  sellerManaged?: boolean
}

function slugifyProductId(raw: string) {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function AdminAgriProducts() {
  const { refresh } = useAgriCatalog()

  const [tab, setTab] = useState<'orders' | 'inventory' | 'catalog'>('orders')

  // Orders state
  const [orders, setOrders] = useState<OrderListRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const limit = 20
  const [statusF, setStatusF] = useState<string>('all')
  const [districtF, setDistrictF] = useState<string>('all')
  const [searchF, setSearchF] = useState('')
  const [ordersLoading, setOrdersLoading] = useState(true)
  const [ordersError, setOrdersError] = useState<string | null>(null)

  const [stats, setStats] = useState<{
    pendingOrders: number
    outForDelivery: number
    delivered: number
  } | null>(null)

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detail, setDetail] = useState<OrderDetail | null>(null)

  const [patching, setPatching] = useState(false)
  const [statusNext, setStatusNext] = useState('')
  const [publicMessage, setPublicMessage] = useState('')
  const [estimatedLocal, setEstimatedLocal] = useState('')
  const [trackingRef, setTrackingRef] = useState('')
  const [adminInternalNote, setAdminInternalNote] = useState('')

  // Inventory state
  const [stockLoading, setStockLoading] = useState(false)
  const [stockError, setStockError] = useState<string | null>(null)
  const [stockRows, setStockRows] = useState<
    { productId: string; name: string; pricePerUnit: number; qtyUnits: number; sellerManaged: boolean }[]
  >([])
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})
  const [stockDirty, setStockDirty] = useState<Record<string, boolean>>({})

  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({})
  const [priceDirty, setPriceDirty] = useState<Record<string, boolean>>({})
  const [saveStockKey, setSaveStockKey] = useState<string | null>(null)

  // Catalog state
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [catalogRows, setCatalogRows] = useState<CatalogRow[]>([])

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null)
  const [editTargetId, setEditTargetId] = useState<string>('')
  const [catalogFormError, setCatalogFormError] = useState<string | null>(null)
  const [catalogSaving, setCatalogSaving] = useState(false)
  const [catalogDeletingId, setCatalogDeletingId] = useState<string | null>(null)

  const [fSlug, setFSlug] = useState('')
  const [fName, setFName] = useState('')
  const [fCategory, setFCategory] = useState<'paddy-seeds' | 'agri-tools'>('paddy-seeds')
  const [fShortDesc, setFShortDesc] = useState('')
  const [fUnitLabel, setFUnitLabel] = useState('')
  const [fUnitStep, setFUnitStep] = useState<number>(1)
  const [fPricePerUnit, setFPricePerUnit] = useState<number>(0)
  const [fImageSrc, setFImageSrc] = useState('')
  const [fActive, setFActive] = useState(true)
  const [fInitialQtyUnits, setFInitialQtyUnits] = useState('')

  const createProductIdPreview = useMemo(() => {
    if (modalMode !== 'create') return ''
    return slugifyProductId(fSlug)
  }, [modalMode, fSlug])

  const loadOrders = useCallback(async () => {
    setOrdersError(null)
    setOrdersLoading(true)
    const qs = new URLSearchParams()
    qs.set('page', String(page))
    qs.set('limit', String(limit))
    if (statusF !== 'all') qs.set('status', statusF)
    if (districtF !== 'all') qs.set('district', districtF)
    if (searchF.trim()) qs.set('search', searchF.trim())

    try {
      const res = await fetch(apiUrl(`/api/admin/agri-orders?${qs.toString()}`), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { orders?: OrderListRow[]; total?: number; message?: string } | null
      if (!res.ok) {
        setOrdersError(data?.message || 'Could not load orders.')
        setOrders([])
        setTotal(0)
        return
      }
      setOrders(data?.orders ?? [])
      setTotal(typeof data?.total === 'number' ? data.total : 0)
    } finally {
      setOrdersLoading(false)
    }
  }, [page, statusF, districtF, searchF])

  useEffect(() => {
    void loadOrders()
  }, [loadOrders])

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/agri-order-stats'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | {
            confirmed?: number
            outForDelivery?: number
            delivered?: number
            cancelled?: number
            message?: string
          }
        | null

      if (!res.ok) return

      setStats({
        pendingOrders: typeof data?.confirmed === 'number' ? data.confirmed : 0,
        outForDelivery: typeof data?.outForDelivery === 'number' ? data.outForDelivery : 0,
        delivered: typeof data?.delivered === 'number' ? data.delivered : 0,
      })
    } catch {
      /* ignore */
    }
  }, [])

  useEffect(() => {
    void loadStats()
  }, [loadStats])

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true)
    setDetailError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/agri-orders/${encodeURIComponent(id)}`), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { order?: OrderDetail; message?: string } | null
      if (!res.ok) {
        setDetailError(data?.message || 'Could not load order.')
        setDetail(null)
        return
      }
      const o = data?.order ?? null
      setDetail(o)
      if (o) {
        setEstimatedLocal(toDatetimeLocalValue(o.estimatedDeliveryAt))
        setTrackingRef(o.trackingRef ?? '')
        setAdminInternalNote(o.adminInternalNote ?? '')
        const next = NEXT_STATUS[o.status] ?? []
        setStatusNext(next[0] ?? '')
      }
    } catch {
      setDetailError('Could not load order.')
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!detailId) return
    void loadDetail(detailId)
  }, [detailId, loadDetail])

  async function applyPatch() {
    if (!detail) return
    setPatching(true)
    setDetailError(null)
    try {
      const body: Record<string, unknown> = {}

      if (statusNext && statusNext !== detail.status) {
        body.status = statusNext
        if (publicMessage.trim()) body.publicMessage = publicMessage.trim()
      } else if (publicMessage.trim()) {
        body.publicMessage = publicMessage.trim()
      }

      const newEstIso = fromDatetimeLocalValue(estimatedLocal)
      const prevIso = detail.estimatedDeliveryAt ? new Date(detail.estimatedDeliveryAt).toISOString() : null
      if (prevIso !== newEstIso) body.estimatedDeliveryAt = newEstIso

      if (trackingRef !== (detail.trackingRef ?? '')) body.trackingRef = trackingRef
      if (adminInternalNote !== (detail.adminInternalNote ?? '')) body.adminInternalNote = adminInternalNote

      if (Object.keys(body).length === 0) {
        setDetailError('Nothing to save.')
        return
      }

      const res = await fetch(apiUrl(`/api/admin/agri-orders/${detail.id}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => null)) as { order?: OrderDetail; message?: string } | null
      if (!res.ok) {
        setDetailError(data?.message || 'Could not update order.')
        return
      }

      const o = data?.order
      if (o) {
        setDetail(o)
        setEstimatedLocal(toDatetimeLocalValue(o.estimatedDeliveryAt))
        setTrackingRef(o.trackingRef ?? '')
        setAdminInternalNote(o.adminInternalNote ?? '')
        const next = NEXT_STATUS[o.status] ?? []
        setStatusNext(next[0] ?? '')
        setPublicMessage('')
      }

      await loadOrders()
      await loadStats()
    } finally {
      setPatching(false)
    }
  }

  async function loadStock() {
    setStockLoading(true)
    setStockError(null)
    try {
      const res = await fetch(apiUrl('/api/admin/agri-stock'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | {
            products?: {
              productId: string
              name: string
              pricePerUnit: number
              qtyUnits: number
              sellerManaged?: boolean
            }[]
            message?: string
          }
        | null
      if (!res.ok) {
        setStockError(data?.message || 'Could not load stock.')
        setStockRows([])
        return
      }
      const rows = (data?.products ?? []).map((p) => ({
        productId: p.productId,
        name: p.name,
        pricePerUnit: Number(p.pricePerUnit ?? 0),
        qtyUnits: Number(p.qtyUnits ?? 0),
        sellerManaged: Boolean(p.sellerManaged),
      }))
      setStockRows(rows)
      const d: Record<string, string> = {}
      const dirty: Record<string, boolean> = {}
      const pd: Record<string, string> = {}
      const pdirty: Record<string, boolean> = {}
      for (const r of rows) {
        d[r.productId] = String(r.qtyUnits)
        dirty[r.productId] = false
        pd[r.productId] = String(r.pricePerUnit)
        pdirty[r.productId] = false
      }
      setStockDrafts(d)
      setStockDirty(dirty)
      setPriceDrafts(pd)
      setPriceDirty(pdirty)
    } catch {
      setStockError('Could not load stock.')
      setStockRows([])
    } finally {
      setStockLoading(false)
    }
  }

  useEffect(() => {
    if (tab !== 'inventory') return
    void loadStock()
  }, [tab])

  async function saveStockRow(productId: string) {
    const row = stockRows.find((r) => r.productId === productId)
    if (row?.sellerManaged) {
      setStockError('Seller-managed products: price and stock are edited by the seller.')
      return
    }
    const current = row?.qtyUnits ?? 0
    const shouldUpdateQty = stockDirty[productId] === true
    const rawQty = shouldUpdateQty ? stockDrafts[productId] ?? String(current) : String(current)
    const qty = Number(rawQty)

    const currentPrice = row?.pricePerUnit ?? 0
    const shouldUpdatePrice = priceDirty[productId] === true
    const rawPrice = shouldUpdatePrice ? priceDrafts[productId] ?? String(currentPrice) : String(currentPrice)
    const pricePerUnit = Number(rawPrice)

    if (!shouldUpdateQty && !shouldUpdatePrice) {
      setStockError('Nothing to save.')
      return
    }

    if (shouldUpdateQty && (!Number.isFinite(qty) || qty < 0)) {
      setStockError('Enter a valid quantity (units).')
      return
    }
    if (shouldUpdatePrice && (!Number.isFinite(pricePerUnit) || pricePerUnit < 0)) {
      setStockError('Enter a valid price per unit.')
      return
    }

    const payload: Record<string, unknown> = {}
    if (shouldUpdateQty) payload.qtyUnits = Math.round(qty * 100) / 100
    if (shouldUpdatePrice) payload.pricePerUnit = Math.round(pricePerUnit * 100) / 100
    setSaveStockKey(productId)
    setStockError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/agri-stock/${encodeURIComponent(productId)}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setStockError(data?.message || 'Could not save stock.')
        return
      }
      await loadStock()
    } finally {
      setSaveStockKey(null)
    }
  }

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true)
    setCatalogError(null)
    try {
      const res = await fetch(apiUrl('/api/admin/agri-products'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { products?: CatalogRow[]; message?: string } | null
      if (!res.ok) {
        setCatalogError(data?.message || 'Could not load catalog.')
        setCatalogRows([])
        return
      }
      setCatalogRows((data?.products ?? []) as CatalogRow[])
    } catch {
      setCatalogError('Could not load catalog.')
      setCatalogRows([])
    } finally {
      setCatalogLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tab !== 'catalog') return
    void loadCatalog()
  }, [tab, loadCatalog])

  function openCreate() {
    setCatalogFormError(null)
    setModalMode('create')
    setEditTargetId('')
    setFSlug('')
    setFName('')
    setFCategory('paddy-seeds')
    setFShortDesc('')
    setFUnitLabel('')
    setFUnitStep(1)
    setFPricePerUnit(0)
    setFImageSrc('')
    setFActive(true)
    setFInitialQtyUnits('')
  }

  function openEdit(row: CatalogRow) {
    if (row.sellerManaged) {
      setCatalogFormError('Seller-managed products are updated by the seller from their dashboard.')
      return
    }
    setCatalogFormError(null)
    setModalMode('edit')
    setEditTargetId(row.productId)
    setFSlug(row.slug)
    setFName(row.name)
    setFCategory(row.category)
    setFShortDesc(row.shortDescription)
    setFUnitLabel(row.unitLabel)
    setFUnitStep(row.unitStep)
    setFPricePerUnit(row.pricePerUnit)
    setFImageSrc(row.imageSrc)
    setFActive(row.active)
    setFInitialQtyUnits('')
  }

  function closeModal() {
    if (catalogSaving) return
    setModalMode(null)
    setEditTargetId('')
  }

  async function submitCatalog(e: FormEvent) {
    e.preventDefault()
    setCatalogFormError(null)
    if (!fSlug.trim() || !fName.trim() || !fShortDesc.trim() || !fUnitLabel.trim()) {
      setCatalogFormError('Fill in required fields: slug, name, description, and unit label.')
      return
    }
    if (!Number.isFinite(fUnitStep) || fUnitStep <= 0) {
      setCatalogFormError('unitStep must be a number > 0.')
      return
    }
    if (!Number.isFinite(fPricePerUnit) || fPricePerUnit < 0) {
      setCatalogFormError('pricePerUnit must be >= 0.')
      return
    }

    const payload: Record<string, unknown> = {
      slug: fSlug.trim(),
      name: fName.trim(),
      shortDescription: fShortDesc.trim(),
      category: fCategory,
      unitLabel: fUnitLabel.trim(),
      unitStep: Number(fUnitStep),
      pricePerUnit: Number(fPricePerUnit),
      imageSrc: fImageSrc.trim(),
      active: fActive,
    }

    if (modalMode === 'create') {
      const raw = fInitialQtyUnits.trim()
      if (raw) {
        const n = Number(raw)
        if (!Number.isFinite(n) || n < 0) {
          setCatalogFormError('Initial stock must be a valid non-negative number.')
          return
        }
        payload.initialQtyUnits = n
      }
    }

    setCatalogSaving(true)
    try {
      if (modalMode === 'create') {
        const res = await fetch(apiUrl('/api/admin/agri-products'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setCatalogFormError(data?.message || 'Could not create product.')
          return
        }
      } else if (modalMode === 'edit') {
        const res = await fetch(apiUrl(`/api/admin/agri-products/${encodeURIComponent(editTargetId)}`), {
          method: 'PUT',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setCatalogFormError(data?.message || 'Could not update product.')
          return
        }
      }

      setModalMode(null)
      setEditTargetId('')
      await loadCatalog()
      await refresh()
    } finally {
      setCatalogSaving(false)
    }
  }

  async function toggleActive(row: CatalogRow) {
    const res = await fetch(apiUrl(`/api/admin/agri-products/${encodeURIComponent(row.productId)}/active`), {
      method: 'PATCH',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !row.active }),
    })
    if (res.ok) {
      await loadCatalog()
      await refresh()
    }
  }

  async function deleteCatalogProduct(row: CatalogRow) {
    if (catalogDeletingId) return
    const confirmed = window.confirm(`Delete "${row.name}" permanently from seeds/tools catalog?`)
    if (!confirmed) return

    setCatalogError(null)
    setCatalogDeletingId(row.productId)
    try {
      const res = await fetch(apiUrl(`/api/admin/agri-products/${encodeURIComponent(row.productId)}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setCatalogError(data?.message || 'Could not delete product.')
        return
      }
      await loadCatalog()
      await refresh()
    } finally {
      setCatalogDeletingId(null)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  const nextOptions = detail ? NEXT_STATUS[detail.status] ?? [] : []

  return (
    <div className="admin-consultations admin-machinery-management">
      {ordersError ? <div className="admin-users__banner admin-users__banner--error">{ordersError}</div> : null}

      <div className="admin-fert-tabs">
        <button
          type="button"
          className={`admin-fert-tabs__btn${tab === 'orders' ? ' admin-fert-tabs__btn--active' : ''}`}
          onClick={() => setTab('orders')}
        >
          Orders
        </button>
        <button
          type="button"
          className={`admin-fert-tabs__btn${tab === 'inventory' ? ' admin-fert-tabs__btn--active' : ''}`}
          onClick={() => setTab('inventory')}
        >
          Inventory
        </button>
        <button
          type="button"
          className={`admin-fert-tabs__btn${tab === 'catalog' ? ' admin-fert-tabs__btn--active' : ''}`}
          onClick={() => setTab('catalog')}
        >
          Seeds & Tools catalog
        </button>

        {tab === 'catalog' ? (
          <div className="admin-fert-tabs__actions">
            <button type="button" className="admin-consultations__addOfficer" onClick={openCreate}>
              + Add product
            </button>
          </div>
        ) : null}
      </div>

      {tab === 'orders' ? (
        <>
          {ordersLoading ? (
            <p className="admin-users__muted">Loading…</p>
          ) : (
            <>
              <div className="admin-consultations__stats">
                <div className="admin-consultations__stat admin-consultations__stat--amber">
                  <span className="admin-consultations__statLabel">Pending orders</span>
                  <span className="admin-consultations__statValue">{stats?.pendingOrders ?? 0}</span>
                </div>
                <div className="admin-consultations__stat admin-consultations__stat--blue">
                  <span className="admin-consultations__statLabel">Out for delivery</span>
                  <span className="admin-consultations__statValue">{stats?.outForDelivery ?? 0}</span>
                </div>
                <div className="admin-consultations__stat admin-consultations__stat--green">
                  <span className="admin-consultations__statLabel">Delivered</span>
                  <span className="admin-consultations__statValue">{stats?.delivered ?? 0}</span>
                </div>
              </div>
              <div className="admin-users__tableWrap">
              <div className="admin-consultations__filters">
                <label className="admin-consultations__filter">
                  <span>Status</span>
                  <select
                    value={statusF}
                    onChange={(e) => {
                      setPage(1)
                      setStatusF(e.target.value)
                    }}
                  >
                    <option value="all">All</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {statusLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-consultations__filter">
                  <span>District</span>
                  <select
                    value={districtF}
                    onChange={(e) => {
                      setPage(1)
                      setDistrictF(e.target.value)
                    }}
                  >
                    <option value="all">All</option>
                    {SRI_LANKA_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="admin-consultations__filter admin-consultations__filter--grow">
                  <span>Search</span>
                  <input
                    type="search"
                    value={searchF}
                    onChange={(e) => {
                      setPage(1)
                      setSearchF(e.target.value)
                    }}
                    placeholder="Order code, email, phone…"
                  />
                </label>
              </div>

              <table className="admin-users__table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>District</th>
                    <th>Status</th>
                    <th>Total</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={7}>
                        <span className="admin-users__muted">No orders match your filters.</span>
                      </td>
                    </tr>
                  ) : (
                    orders.map((r) => (
                      <tr key={r.id}>
                        <td className="admin-consultations__mono">{r.orderCode}</td>
                        <td>
                          {new Date(r.createdAt).toLocaleString('en-LK', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td>
                          {r.shipping?.firstName} {r.shipping?.lastName}
                          <div className="admin-consultations__sub">{r.shipping?.email}</div>
                          {r.user ? (
                            <div className="admin-consultations__sub">
                              Account: {r.user.name} ({r.user.email})
                            </div>
                          ) : null}
                        </td>
                        <td>{r.shipping?.district ?? '—'}</td>
                        <td>
                          <span className={`services-request__statusBadge ${statusPillClass(r.status)}`}>
                            {statusLabel(r.status)}
                          </span>
                        </td>
                        <td>Rs. {Number(r.totalRs).toFixed(2)}</td>
                        <td>
                          <button
                            type="button"
                            className="admin-consultations__linkbtn"
                            onClick={() => setDetailId(r.id)}
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>

              <div className="admin-consultations__pager">
                <span>
                  Showing {from}-{to} of {total} orders
                </span>
                <div className="admin-consultations__pagerBtns">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Prev
                  </button>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </button>
                </div>
              </div>
              </div>
            </>
          )}
        </>
      ) : null}

      {tab === 'inventory' ? (
        <>
          {stockError ? <div className="admin-users__banner admin-users__banner--error">{stockError}</div> : null}
          <p className="admin-users__muted" style={{ marginBottom: '0.75rem' }}>
            Rows marked <strong>seller-managed</strong> show price and stock for reference only; the seller updates them
            from the seller dashboard.
          </p>
          {stockLoading ? (
            <p className="admin-users__muted">Loading inventory…</p>
          ) : (
            <div className="admin-users__tableWrap">
              <table className="admin-users__table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Price / unit</th>
                    <th>Stock</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {stockRows.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="admin-users__muted">
                        No products found.
                      </td>
                    </tr>
                  ) : (
                    stockRows.map((r) => (
                      <tr key={r.productId}>
                        <td>
                          {r.name}
                          {r.sellerManaged ? (
                            <div className="admin-consultations__sub">Seller-managed</div>
                          ) : null}
                        </td>
                        <td>
                          {r.sellerManaged ? (
                            <span className="admin-users__muted">{r.pricePerUnit}</span>
                          ) : (
                            <div className="admin-fert-stockUpdate">
                              <input
                                type="number"
                                min={0}
                                step={0.01}
                                value={
                                  priceDirty[r.productId]
                                    ? priceDrafts[r.productId] ?? String(r.pricePerUnit)
                                    : String(r.pricePerUnit)
                                }
                                onChange={(e) => {
                                  const v = e.target.value
                                  setPriceDrafts((prev) => ({ ...prev, [r.productId]: v }))
                                  setPriceDirty((prev) => ({ ...prev, [r.productId]: true }))
                                }}
                                aria-label={`Update price per unit for ${r.name}`}
                              />
                            </div>
                          )}
                        </td>
                        <td>
                          {r.sellerManaged ? (
                            <span className="admin-users__muted">{r.qtyUnits}</span>
                          ) : (
                            <div className="admin-fert-stockUpdate">
                              <input
                                type="number"
                                min={0}
                                step={0.01}
                                value={
                                  stockDirty[r.productId]
                                    ? stockDrafts[r.productId] ?? String(r.qtyUnits)
                                    : String(r.qtyUnits)
                                }
                                onChange={(e) => {
                                  const v = e.target.value
                                  setStockDrafts((prev) => ({ ...prev, [r.productId]: v }))
                                  setStockDirty((prev) => ({ ...prev, [r.productId]: true }))
                                }}
                                aria-label={`Update stock for ${r.name}`}
                              />
                            </div>
                          )}
                        </td>
                        <td>
                          {r.sellerManaged ? (
                            <span className="admin-users__muted">—</span>
                          ) : (
                            <button
                              type="button"
                              className="admin-consultations__linkbtn"
                              disabled={saveStockKey === r.productId}
                              onClick={() => void saveStockRow(r.productId)}
                            >
                              {saveStockKey === r.productId ? 'Saving…' : 'Save'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      ) : null}

      {tab === 'catalog' ? (
        <>
          {catalogError ? <div className="admin-users__banner admin-users__banner--error">{catalogError}</div> : null}
          {catalogLoading ? (
            <p className="admin-users__muted">Loading catalog…</p>
          ) : (
            <div className="admin-users__tableWrap admin-consultations__tableWrap">
              <table className="admin-users__table">
                <thead>
                  <tr>
                    <th>Product ID</th>
                    <th>Name</th>
                    <th>Category</th>
                    <th>Active</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {catalogRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="admin-users__muted">
                        No catalog items.
                      </td>
                    </tr>
                  ) : (
                    catalogRows.map((row) => (
                      <tr key={row.productId}>
                        <td className="admin-consultations__mono">{row.productId}</td>
                        <td className="admin-consultations__clamp">
                          {row.name}
                          {row.sellerManaged ? (
                            <div className="admin-consultations__sub">Seller-managed (edit via seller)</div>
                          ) : null}
                        </td>
                        <td>
                          {row.categoryLabel}
                          <div className="admin-consultations__sub">{row.unitLabel}</div>
                        </td>
                        <td>{row.active ? 'Yes' : 'No'}</td>
                        <td>
                          <div className="admin-machinery-catalog__actions">
                            <button
                              type="button"
                              className="admin-consultations__linkbtn"
                              disabled={Boolean(row.sellerManaged)}
                              title={
                                row.sellerManaged
                                  ? 'Seller-managed: catalog details are edited by the seller.'
                                  : undefined
                              }
                              onClick={() => openEdit(row)}
                            >
                              Edit
                            </button>
                            <button type="button" className="admin-consultations__linkbtn" onClick={() => void toggleActive(row)}>
                              {row.active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              className="admin-consultations__linkbtn services-request__tableActionLink--danger"
                              disabled={catalogDeletingId === row.productId}
                              onClick={() => void deleteCatalogProduct(row)}
                            >
                              {catalogDeletingId === row.productId ? 'Deleting…' : 'Delete'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <p style={{ marginTop: '0.75rem' }} className="admin-users__muted">
                Public store shows only active items.
              </p>
            </div>
          )}
        </>
      ) : null}

      {modalMode ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agri-catalog-modal-title"
          onClick={() => closeModal()}
        >
          <div
            className="admin-consultations__modal admin-consultations__modal--wide admin-fert-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="agri-catalog-modal-title">
              {modalMode === 'create' ? 'Add seed/tool product' : 'Edit seed/tool product'}
            </h3>
            {catalogFormError ? (
              <div className="admin-users__banner admin-users__banner--error" style={{ margin: '0 1.75rem' }}>
                {catalogFormError}
              </div>
            ) : null}

            <form onSubmit={(e) => void submitCatalog(e)}>
              <section className="admin-fert-modal__section admin-fert-modal__section--form">
                <h4 className="admin-fert-modal__sectionTitle">Core</h4>

                <p className="admin-users__muted" style={{ margin: '0 1.75rem 1rem' }}>
                  <span>Product ID (read-only): </span>
                  <code className="admin-consultations__mono">
                    {modalMode === 'create' ? createProductIdPreview || '—' : editTargetId || '—'}
                  </code>
                </p>

                <div className="admin-fert-modal__fieldRow">
                  <label className="admin-fert-modal__field admin-fert-modal__field--grow">
                    <span className="admin-fert-modal__label">Slug *</span>
                    <input
                      className="admin-fert-modal__input"
                      value={fSlug}
                      onChange={(e) => setFSlug(e.target.value)}
                      required
                    />
                  </label>
                  <label className="admin-fert-modal__field admin-fert-modal__field--grow">
                    <span className="admin-fert-modal__label">Category *</span>
                    <select className="admin-fert-modal__select" value={fCategory} onChange={(e) => setFCategory(e.target.value as any)}>
                      <option value="paddy-seeds">Paddy Seeds</option>
                      <option value="agri-tools">Agricultural Tools</option>
                    </select>
                  </label>
                </div>

                <label className="admin-fert-modal__field">
                  <span className="admin-fert-modal__label">Name *</span>
                  <input className="admin-fert-modal__input" value={fName} onChange={(e) => setFName(e.target.value)} required />
                </label>

                <label className="admin-fert-modal__field">
                  <span className="admin-fert-modal__label">Short description *</span>
                  <textarea
                    className="admin-fert-modal__textarea"
                    rows={3}
                    value={fShortDesc}
                    onChange={(e) => setFShortDesc(e.target.value)}
                    required
                  />
                </label>
              </section>

              <section className="admin-fert-modal__section admin-fert-modal__section--form">
                <h4 className="admin-fert-modal__sectionTitle">Pricing & unit</h4>

                <div className="admin-fert-modal__fieldRow">
                  <label className="admin-fert-modal__field admin-fert-modal__field--grow">
                    <span className="admin-fert-modal__label">Unit label *</span>
                    <input className="admin-fert-modal__input" value={fUnitLabel} onChange={(e) => setFUnitLabel(e.target.value)} required />
                  </label>
                  <label className="admin-fert-modal__field">
                    <span className="admin-fert-modal__label">Unit step *</span>
                    <input
                      className="admin-fert-modal__input"
                      type="number"
                      min={0.01}
                      step={0.01}
                      value={fUnitStep}
                      onChange={(e) => setFUnitStep(Number(e.target.value))}
                      required
                    />
                  </label>
                </div>

                <label className="admin-fert-modal__field">
                  <span className="admin-fert-modal__label">Price per unit (Rs) *</span>
                  <input
                    className="admin-fert-modal__input"
                    type="number"
                    min={0}
                    step={0.01}
                    value={fPricePerUnit}
                    onChange={(e) => setFPricePerUnit(Number(e.target.value))}
                    required
                  />
                </label>

                <label className="admin-fert-modal__field">
                  <span className="admin-fert-modal__label">Image URL (optional)</span>
                  <input className="admin-fert-modal__input" value={fImageSrc} onChange={(e) => setFImageSrc(e.target.value)} placeholder="/agri-products/your.png" />
                </label>

                <label className="admin-consultations__filter admin-consultations__checks">
                  <input type="checkbox" checked={fActive} onChange={(e) => setFActive(e.target.checked)} />
                  <span>Active (visible to farmers)</span>
                </label>
              </section>

              {/* Specs & highlights are intentionally not editable in essential-only mode. */}

              {modalMode === 'create' ? (
                <section className="admin-fert-modal__section admin-fert-modal__section--form">
                  <h4 className="admin-fert-modal__sectionTitle">Initial stock</h4>
                  <label className="admin-fert-modal__field">
                    <span className="admin-fert-modal__label">Qty units (optional)</span>
                    <input
                      className="admin-fert-modal__input"
                      type="number"
                      min={0}
                      step={0.01}
                      value={fInitialQtyUnits}
                      onChange={(e) => setFInitialQtyUnits(e.target.value)}
                      placeholder="Leave blank to use default"
                    />
                  </label>
                </section>
              ) : null}

              <div className="admin-fert-modal__actions">
                <button type="submit" className="admin-fert-modal__btnPrimary" disabled={catalogSaving}>
                  {catalogSaving ? 'Saving…' : 'Save'}
                </button>
                <button type="button" className="admin-fert-modal__btnGhost" onClick={closeModal} disabled={catalogSaving}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {detailId ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="agri-order-modal-title"
          onClick={() => setDetailId(null)}
        >
          <div
            className="admin-consultations__modal admin-consultations__modal--wide admin-fert-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading ? (
              <p className="admin-users__muted">Loading…</p>
            ) : detailError ? (
              <div className="admin-users__banner admin-users__banner--error">{detailError}</div>
            ) : detail ? (
              <>
                <header className="admin-fert-modal__header">
                  <h3 id="agri-order-modal-title">Agri order</h3>
                  <p className="admin-fert-modal__code">{detail.orderCode}</p>
                  <OrderStatusStepper status={detail.status} />
                </header>

                <section className="admin-fert-modal__section">
                  <h4 className="admin-fert-modal__sectionTitle">Order summary</h4>
                  <div className="admin-fert-modal__summaryGrid">
                    <div className="admin-fert-modal__kv">
                      <span className="admin-fert-modal__k">Total</span>
                      <span className="admin-fert-modal__v">Rs. {detail.totalRs.toFixed(2)}</span>
                    </div>
                    <div className="admin-fert-modal__kv">
                      <span className="admin-fert-modal__k">District</span>
                      <span className="admin-fert-modal__v">{detail.shipping?.district ?? '—'}</span>
                    </div>
                    <div className="admin-fert-modal__kv">
                      <span className="admin-fert-modal__k">Payment</span>
                      <span className="admin-fert-modal__v">{detail.payment?.label ?? '—'}</span>
                    </div>
                    <div className="admin-fert-modal__kv">
                      <span className="admin-fert-modal__k">Status</span>
                      <span className="admin-fert-modal__v">
                        <span className={`services-request__statusBadge ${statusPillClass(detail.status)}`}>
                          {statusLabel(detail.status)}
                        </span>
                      </span>
                    </div>
                  </div>
                </section>

                <section className="admin-fert-modal__section">
                  <h4 className="admin-fert-modal__sectionTitle">Items</h4>
                  <div className="admin-fert-modal__tableWrap">
                    <table className="admin-fert-modal__linesTable">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Qty</th>
                          <th className="admin-fert-modal__num">Line total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.lines.map((l) => (
                          <tr key={l.productId}>
                            <td>{l.productName}</td>
                            <td>{l.qtyUnits} units</td>
                            <td className="admin-fert-modal__num">Rs. {l.lineTotal.toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="admin-fert-modal__section">
                  <h4 className="admin-fert-modal__sectionTitle">Shipping address</h4>
                  <p className="admin-fert-modal__bodyText">
                    <strong>
                      {detail.shipping?.firstName} {detail.shipping?.lastName}
                    </strong>
                  </p>
                  <p className="admin-fert-modal__bodyText">{detail.shipping?.address}</p>
                  {detail.shipping?.address2 ? <p className="admin-fert-modal__bodyText">{detail.shipping.address2}</p> : null}
                  <p className="admin-fert-modal__bodyText">{detail.shipping?.district}</p>
                  <p className="admin-fert-modal__bodyText">
                    <a href={`tel:${detail.shipping?.phone}`}>{detail.shipping?.phone}</a>
                    {' · '}
                    <a href={`mailto:${detail.shipping?.email}`}>{detail.shipping?.email}</a>
                  </p>
                </section>

                <section className="admin-fert-modal__section">
                  <h4 className="admin-fert-modal__sectionTitle">Activity timeline</h4>
                  <ul className="admin-fert-modal__timeline">
                    {detail.fulfillmentEvents.map((ev, i) => (
                      <li key={`${ev.at}-${i}`}>
                        <span className="admin-fert-modal__timelineWhen">
                          {new Date(ev.at).toLocaleString('en-LK', { dateStyle: 'medium', timeStyle: 'short' })}
                        </span>
                        <span className="admin-fert-modal__timelineStatus">{statusLabel(ev.status)}</span>
                        {ev.message ? <span className="admin-fert-modal__timelineMsg">{ev.message}</span> : null}
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="admin-fert-modal__section admin-fert-modal__section--form">
                  <h4 className="admin-fert-modal__sectionTitle">Update delivery & status</h4>
                  <p className="admin-fert-modal__hint">
                    Move the order through: <strong>Confirmed</strong> → <strong>Out for delivery</strong> →{' '}
                    <strong>Delivered</strong>, or <strong>Cancel</strong> if needed. Add an optional message for the customer.
                  </p>

                  {nextOptions.length > 0 ? (
                    <label className="admin-fert-modal__field">
                      <span className="admin-fert-modal__label">Next status</span>
                      <select className="admin-fert-modal__select" value={statusNext} onChange={(e) => setStatusNext(e.target.value)}>
                        {nextOptions.map((s) => (
                          <option key={s} value={s}>
                            {statusLabel(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <p className="admin-fert-modal__hint">No further status changes are available for this order.</p>
                  )}

                  <label className="admin-fert-modal__field">
                    <span className="admin-fert-modal__label">Message to customer (optional)</span>
                    <textarea
                      className="admin-fert-modal__textarea"
                      rows={3}
                      value={publicMessage}
                      onChange={(e) => setPublicMessage(e.target.value)}
                      placeholder="Shown on order tracking with this update."
                    />
                  </label>

                  <div className="admin-fert-modal__fieldRow">
                    <label className="admin-fert-modal__field admin-fert-modal__field--grow">
                      <span className="admin-fert-modal__label">Estimated delivery</span>
                      <input
                        className="admin-fert-modal__input"
                        type="datetime-local"
                        value={estimatedLocal}
                        onChange={(e) => setEstimatedLocal(e.target.value)}
                      />
                    </label>
                    <label className="admin-fert-modal__field admin-fert-modal__field--grow">
                      <span className="admin-fert-modal__label">Tracking / batch reference</span>
                      <input
                        className="admin-fert-modal__input"
                        value={trackingRef}
                        onChange={(e) => setTrackingRef(e.target.value)}
                        placeholder="e.g. Vehicle / batch ID"
                      />
                    </label>
                  </div>

                  <label className="admin-fert-modal__field">
                    <span className="admin-fert-modal__label">Internal note (staff only)</span>
                    <textarea
                      className="admin-fert-modal__textarea admin-fert-modal__textarea--internal"
                      rows={3}
                      value={adminInternalNote}
                      onChange={(e) => setAdminInternalNote(e.target.value)}
                      placeholder="Not visible to the customer."
                    />
                  </label>
                </section>

                <div className="admin-fert-modal__actions">
                  <button type="button" className="admin-fert-modal__btnPrimary" disabled={patching} onClick={() => void applyPatch()}>
                    {patching ? 'Saving…' : 'Save changes'}
                  </button>
                  <button type="button" className="admin-fert-modal__btnGhost" onClick={() => setDetailId(null)}>
                    Close
                  </button>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: '1rem', textAlign: 'center' }}>
        <Link className="fs-link" to="/products-store">
          Go to public products store
        </Link>
      </div>
    </div>
  )
}

