import { type CSSProperties, type FormEvent, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'

type ListingRow = {
  id: string
  status: string
  name: string
  shortDescription: string
  category: string
  categoryLabel: string
  unitLabel: string
  unitStep: number
  imageSrc: string
  sellerBasePricePerUnit: number
  initialQtyUnits: number
  rejectionReason: string
  approvedProductId: string
  createdAt: string
  highlights?: string[]
  catalogActive?: boolean
  stockQty?: number
  commissionPercent?: number | null
  finalPricePerUnit?: number | null
}

function formatCommissionPct(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return '—'
  return Number.isInteger(n) ? String(n) : n.toFixed(1)
}

function formatMoneyRs(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return '—'
  return n.toFixed(2)
}

function statusPillClass(s: string) {
  switch (s) {
    case 'approved':
      return 'services-request__statusBadge--completed'
    case 'rejected':
      return 'services-request__statusBadge--cancelled'
    default:
      return 'services-request__statusBadge--pending'
  }
}

const modalOverlayStyle: CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
  padding: '1rem',
}

export default function SellerMySubmissions() {
  const [listings, setListings] = useState<ListingRow[]>([])
  const [listLoading, setListLoading] = useState(true)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [editCategory, setEditCategory] = useState<'paddy-seeds' | 'agri-tools'>('paddy-seeds')
  const [editName, setEditName] = useState('')
  const [editShortDescription, setEditShortDescription] = useState('')
  const [editUnitLabel, setEditUnitLabel] = useState('')
  const [editUnitStep, setEditUnitStep] = useState('1')
  const [editBase, setEditBase] = useState('')
  const [editQty, setEditQty] = useState('')
  const [editImageSrc, setEditImageSrc] = useState('')
  const [editHighlights, setEditHighlights] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [editSaving, setEditSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<ListingRow | null>(null)
  const [deleteBusy, setDeleteBusy] = useState(false)

  const [visibilityBusyId, setVisibilityBusyId] = useState<string | null>(null)

  const loadListings = useCallback(async () => {
    setListLoading(true)
    try {
      const res = await fetch(apiUrl('/api/seller/agri-listings'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { listings?: ListingRow[] } | null
      if (res.ok && Array.isArray(data?.listings)) setListings(data.listings)
      else setListings([])
    } catch {
      setListings([])
    } finally {
      setListLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadListings()
  }, [loadListings])

  function openEdit(row: ListingRow) {
    setEditError(null)
    setEditingId(row.id)
    setEditCategory(row.category === 'agri-tools' ? 'agri-tools' : 'paddy-seeds')
    setEditName(row.name)
    setEditShortDescription(row.shortDescription)
    setEditUnitLabel(row.unitLabel)
    setEditUnitStep(String(row.unitStep))
    setEditBase(String(row.sellerBasePricePerUnit))
    const q = row.stockQty ?? row.initialQtyUnits
    setEditQty(String(q))
    setEditImageSrc(row.imageSrc ?? '')
    setEditHighlights((row.highlights ?? []).join('\n'))
  }

  function closeEdit() {
    setEditingId(null)
    setEditError(null)
  }

  async function saveEdit(e: FormEvent) {
    e.preventDefault()
    if (!editingId) return
    setEditError(null)
    const step = parseFloat(editUnitStep)
    const base = parseFloat(editBase)
    const qty = parseFloat(editQty)
    if (!editName.trim() || !editShortDescription.trim() || !editUnitLabel.trim()) {
      setEditError('Name, description, and unit label are required.')
      return
    }
    if (!Number.isFinite(step) || step <= 0) {
      setEditError('Unit step must be a number greater than zero.')
      return
    }
    if (!Number.isFinite(base) || base < 0) {
      setEditError('Base price must be zero or positive.')
      return
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setEditError('Quantity must be zero or positive.')
      return
    }
    const highlights = editHighlights
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean)

    setEditSaving(true)
    try {
      const res = await fetch(apiUrl(`/api/seller/agri-listings/${editingId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: editName.trim(),
          shortDescription: editShortDescription.trim(),
          category: editCategory,
          unitLabel: editUnitLabel.trim(),
          unitStep: step,
          sellerBasePricePerUnit: base,
          initialQtyUnits: qty,
          imageSrc: editImageSrc.trim(),
          specs: [],
          highlights,
        }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setEditError(data?.message || 'Could not save changes.')
        return
      }
      closeEdit()
      await loadListings()
    } finally {
      setEditSaving(false)
    }
  }

  async function toggleStoreVisibility(row: ListingRow, active: boolean) {
    setVisibilityBusyId(row.id)
    try {
      const res = await fetch(apiUrl(`/api/seller/agri-listings/${row.id}/active`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ active }),
      })
      if (res.ok) await loadListings()
    } finally {
      setVisibilityBusyId(null)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleteBusy(true)
    try {
      const res = await fetch(apiUrl(`/api/seller/agri-listings/${deleteTarget.id}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      if (res.ok) {
        setDeleteTarget(null)
        await loadListings()
      }
    } finally {
      setDeleteBusy(false)
    }
  }

  return (
    <div className="user-dash__panel">
      <p className="admin-users__muted" style={{ marginBottom: '1rem' }}>
        <Link className="fs-link" to="/seller/dashboard">
          ← Submit a new product
        </Link>
      </p>

      <section className="admin-users">
        <h2 className="admin-shell__title" style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
          My submissions
        </h2>
        {listLoading ? (
          <p className="admin-users__muted">Loading…</p>
        ) : listings.length === 0 ? (
          <p className="admin-users__muted">No submissions yet.</p>
        ) : (
          <div className="admin-users__tableWrap">
            <table className="admin-users__table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Base Rs / unit</th>
                  <th>Qty</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Commission %</th>
                  <th>Final price Rs / unit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {listings.map((row) => {
                  const qtyDisplay = row.stockQty ?? row.initialQtyUnits
                  const isLive = row.status === 'approved' && row.approvedProductId
                  const hidden = isLive && row.catalogActive === false
                  return (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.name}</strong>
                        <div className="admin-users__muted" style={{ fontSize: '0.85rem' }}>
                          {row.shortDescription.slice(0, 80)}
                          {row.shortDescription.length > 80 ? '…' : ''}
                        </div>
                      </td>
                      <td>{row.categoryLabel}</td>
                      <td>{row.sellerBasePricePerUnit}</td>
                      <td>{qtyDisplay}</td>
                      <td>
                        <span className={`services-request__statusBadge ${statusPillClass(row.status)}`}>
                          {row.status}
                        </span>
                        {hidden ? (
                          <div className="admin-users__muted" style={{ fontSize: '0.75rem' }}>
                            Hidden from store
                          </div>
                        ) : null}
                        {row.status === 'pending' ? (
                          <div className="admin-users__muted" style={{ fontSize: '0.75rem' }}>
                            Awaiting admin
                          </div>
                        ) : null}
                        {row.status === 'rejected' && row.rejectionReason ? (
                          <div className="field__error" style={{ fontSize: '0.8rem', marginTop: '0.25rem' }}>
                            {row.rejectionReason}
                          </div>
                        ) : null}
                      </td>
                      <td>{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '—'}</td>
                      <td className="admin-users__muted">{formatCommissionPct(row.commissionPercent ?? null)}</td>
                      <td className="admin-users__muted">{formatMoneyRs(row.finalPricePerUnit ?? null)}</td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="admin-users__addBtn"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                            onClick={() => openEdit(row)}
                          >
                            Edit
                          </button>
                          {isLive ? (
                            <button
                              type="button"
                              className="admin-shell__logout"
                              style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                              disabled={visibilityBusyId === row.id}
                              onClick={() =>
                                void toggleStoreVisibility(row, row.catalogActive === false)
                              }
                            >
                              {visibilityBusyId === row.id
                                ? '…'
                                : row.catalogActive === false
                                  ? 'Activate in store'
                                  : 'Deactivate'}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="admin-shell__logout"
                            style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                            onClick={() => setDeleteTarget(row)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editingId ? (
        <div style={modalOverlayStyle} role="dialog" aria-modal="true" aria-labelledby="edit-listing-title">
          <div className="auth__card" style={{ maxWidth: '28rem', width: '100%', maxHeight: '90vh', overflow: 'auto' }}>
            <h2 id="edit-listing-title" className="auth__title" style={{ fontSize: '1.1rem' }}>
              Edit listing
            </h2>
            {listings.find((l) => l.id === editingId)?.status === 'rejected' ? (
              <p className="admin-users__muted" style={{ marginBottom: '0.5rem' }}>
                Saving will resubmit this product for admin review.
              </p>
            ) : null}
            {editError ? (
              <p className="auth__formError" role="alert">
                {editError}
              </p>
            ) : null}
            <form className="form" onSubmit={saveEdit}>
              <div className="field">
                <label className="field__label" htmlFor="sub-cat">
                  Category
                </label>
                <select
                  id="sub-cat"
                  className="field__input"
                  value={editCategory}
                  onChange={(ev) =>
                    setEditCategory(ev.target.value === 'agri-tools' ? 'agri-tools' : 'paddy-seeds')
                  }
                >
                  <option value="paddy-seeds">Paddy seeds</option>
                  <option value="agri-tools">Agricultural tools</option>
                </select>
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-name">
                  Product name
                </label>
                <input
                  id="sub-name"
                  className="field__input"
                  value={editName}
                  onChange={(ev) => setEditName(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-desc">
                  Short description
                </label>
                <textarea
                  id="sub-desc"
                  className="field__input"
                  rows={3}
                  value={editShortDescription}
                  onChange={(ev) => setEditShortDescription(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-unit">
                  Unit label
                </label>
                <input
                  id="sub-unit"
                  className="field__input"
                  value={editUnitLabel}
                  onChange={(ev) => setEditUnitLabel(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-step">
                  Unit step
                </label>
                <input
                  id="sub-step"
                  className="field__input"
                  type="number"
                  min={0.01}
                  step="any"
                  value={editUnitStep}
                  onChange={(ev) => setEditUnitStep(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-base">
                  Your base price (Rs / unit)
                </label>
                <input
                  id="sub-base"
                  className="field__input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={editBase}
                  onChange={(ev) => setEditBase(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-qty">
                  Quantity in stock (units)
                </label>
                <input
                  id="sub-qty"
                  className="field__input"
                  type="number"
                  min={0}
                  step="1"
                  value={editQty}
                  onChange={(ev) => setEditQty(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-img">
                  Image URL (optional)
                </label>
                <input
                  id="sub-img"
                  className="field__input"
                  type="url"
                  value={editImageSrc}
                  onChange={(ev) => setEditImageSrc(ev.target.value)}
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sub-high">
                  Highlights (optional)
                </label>
                <textarea
                  id="sub-high"
                  className="field__input"
                  rows={2}
                  value={editHighlights}
                  onChange={(ev) => setEditHighlights(ev.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                <button className="btn btn--gold" type="submit" disabled={editSaving}>
                  {editSaving ? 'Saving…' : 'Save'}
                </button>
                <button type="button" className="admin-shell__logout" disabled={editSaving} onClick={closeEdit}>
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {deleteTarget ? (
        <div style={modalOverlayStyle} role="dialog" aria-modal="true" aria-labelledby="sub-del-title">
          <div className="auth__card" style={{ maxWidth: '22rem', width: '100%' }}>
            <h2 id="sub-del-title" className="auth__title" style={{ fontSize: '1.1rem' }}>
              Delete listing?
            </h2>
            <p className="admin-users__muted">
              {deleteTarget.status === 'approved' && deleteTarget.approvedProductId
                ? 'This will remove the product from the catalog and inventory. Orders already placed are unchanged.'
                : 'This submission will be removed. This cannot be undone.'}
            </p>
            <p>
              <strong>{deleteTarget.name}</strong>
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="admin-shell__logout"
                disabled={deleteBusy}
                onClick={() => void confirmDelete()}
              >
                {deleteBusy ? 'Deleting…' : 'Delete'}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
