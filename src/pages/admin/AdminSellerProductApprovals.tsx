import { useCallback, useEffect, useState } from 'react'

import { apiUrl } from '../../apiBase'

type ListingRow = {
  id: string
  status: string
  name: string
  shortDescription: string
  categoryLabel: string
  unitLabel: string
  unitStep: number
  sellerBasePricePerUnit: number
  initialQtyUnits: number
  rejectionReason: string
  approvedProductId: string
  createdAt: string
  reviewedAt: string | null
  reviewedBy: string
  seller: { businessName: string; email: string }
  /** From live catalog when approved (admin-applied rate) */
  commissionPercent: number | null
  /** Storefront price per unit (updates if seller changes base) */
  buyerPricePerUnit: number | null
}

function formatCommissionPct(n: number | null | undefined) {
  if (n == null || !Number.isFinite(n)) return '—'
  return Number.isInteger(n) ? `${n}%` : `${n.toFixed(1)}%`
}

function formatBuyerRs(n: number | null | undefined) {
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

export default function AdminSellerProductApprovals() {
  /** Pending queue vs read-only history of past decisions */
  const [mainView, setMainView] = useState<'queue' | 'history'>('queue')
  const [historyFilter, setHistoryFilter] = useState<'all' | 'approved' | 'rejected'>('all')
  const [listings, setListings] = useState<ListingRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [defaultCommission, setDefaultCommission] = useState<number>(10)

  const [approveId, setApproveId] = useState<string | null>(null)
  const [commissionInput, setCommissionInput] = useState('')
  const [approveBusy, setApproveBusy] = useState(false)
  const [approveError, setApproveError] = useState<string | null>(null)

  const [rejectId, setRejectId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectBusy, setRejectBusy] = useState(false)
  const [rejectError, setRejectError] = useState<string | null>(null)

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/marketplace-settings'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { defaultCommissionPercent?: number } | null
      if (res.ok && typeof data?.defaultCommissionPercent === 'number') {
        setDefaultCommission(data.defaultCommissionPercent)
      }
    } catch {
      /* keep default */
    }
  }, [])

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const statusParam =
        mainView === 'queue'
          ? 'pending'
          : historyFilter === 'all'
            ? 'history'
            : historyFilter
      const res = await fetch(apiUrl(`/api/admin/seller-agri-listings?status=${statusParam}`), {
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as
        | { listings?: ListingRow[]; message?: string }
        | null
      if (!res.ok) {
        setError(data?.message || 'Could not load listings.')
        setListings([])
        return
      }
      setListings(data?.listings ?? [])
    } finally {
      setLoading(false)
    }
  }, [mainView, historyFilter])

  useEffect(() => {
    void loadSettings()
  }, [loadSettings])

  useEffect(() => {
    void load()
  }, [load])

  function openApprove(row: ListingRow) {
    setApproveError(null)
    setApproveId(row.id)
    setCommissionInput(String(defaultCommission))
  }

  function openReject(row: ListingRow) {
    setRejectError(null)
    setRejectId(row.id)
    setRejectReason('')
  }

  async function confirmApprove() {
    if (!approveId) return
    const pct = parseFloat(commissionInput)
    if (!Number.isFinite(pct) || pct < 0) {
      setApproveError('Enter a valid commission percent (≥ 0).')
      return
    }
    setApproveBusy(true)
    setApproveError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/seller-agri-listings/${approveId}/approve`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ commissionPercent: pct }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setApproveError(data?.message || 'Approve failed.')
        return
      }
      setApproveId(null)
      await load()
    } finally {
      setApproveBusy(false)
    }
  }

  async function confirmReject() {
    if (!rejectId) return
    setRejectBusy(true)
    setRejectError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/seller-agri-listings/${rejectId}/reject`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reason: rejectReason.trim() }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setRejectError(data?.message || 'Reject failed.')
        return
      }
      setRejectId(null)
      await load()
    } finally {
      setRejectBusy(false)
    }
  }

  return (
    <div className="admin-users">
      <div className="admin-fert-tabs" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className={`admin-fert-tabs__btn${mainView === 'queue' ? ' admin-fert-tabs__btn--active' : ''}`}
          onClick={() => setMainView('queue')}
        >
          Pending queue
        </button>
        <button
          type="button"
          className={`admin-fert-tabs__btn${mainView === 'history' ? ' admin-fert-tabs__btn--active' : ''}`}
          onClick={() => setMainView('history')}
        >
          History
        </button>
      </div>

      {mainView === 'history' ? (
        <div className="admin-consultations__filters" style={{ marginBottom: '1rem' }}>
          <label className="admin-consultations__filter">
            <span>Show</span>
            <select
              value={historyFilter}
              onChange={(e) => setHistoryFilter(e.target.value as 'all' | 'approved' | 'rejected')}
            >
              <option value="all">All (approved &amp; rejected)</option>
              <option value="approved">Approved only</option>
              <option value="rejected">Rejected only</option>
            </select>
          </label>
        </div>
      ) : null}

      {error ? (
        <p className="admin-users__banner admin-users__banner--error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="admin-users__muted">Loading…</p>
      ) : listings.length === 0 ? (
        <p className="admin-users__muted">
          {mainView === 'queue'
            ? 'No listings awaiting review.'
            : 'No approval history in this filter yet.'}
        </p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>Seller</th>
                <th>Product</th>
                <th>Category</th>
                <th>Base Rs</th>
                <th>Comm. %</th>
                <th>Buyer Rs / unit</th>
                <th>Qty</th>
                <th>Status</th>
                <th>Submitted</th>
                {mainView === 'history' ? (
                  <>
                    <th>Reviewed</th>
                    <th>Notes</th>
                  </>
                ) : (
                  <th>Actions</th>
                )}
              </tr>
            </thead>
            <tbody>
              {listings.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.seller.businessName || '—'}</strong>
                    <div className="admin-users__muted" style={{ fontSize: '0.85rem' }}>
                      {row.seller.email}
                    </div>
                  </td>
                  <td>
                    {row.name}
                    <div className="admin-users__muted" style={{ fontSize: '0.85rem' }}>
                      {row.shortDescription.slice(0, 70)}
                      {row.shortDescription.length > 70 ? '…' : ''}
                    </div>
                    <div className="admin-users__muted" style={{ fontSize: '0.8rem' }}>
                      {row.unitLabel} · step {row.unitStep}
                    </div>
                  </td>
                  <td>{row.categoryLabel}</td>
                  <td>{row.sellerBasePricePerUnit}</td>
                  <td className="admin-users__muted">{formatCommissionPct(row.commissionPercent)}</td>
                  <td className="admin-users__muted">{formatBuyerRs(row.buyerPricePerUnit)}</td>
                  <td>{row.initialQtyUnits}</td>
                  <td>
                    <span className={`services-request__statusBadge ${statusPillClass(row.status)}`}>
                      {row.status}
                    </span>
                    {row.approvedProductId ? (
                      <div className="admin-users__muted" style={{ fontSize: '0.75rem' }}>
                        {row.approvedProductId}
                      </div>
                    ) : null}
                  </td>
                  <td>{row.createdAt ? new Date(row.createdAt).toLocaleString() : '—'}</td>
                  {mainView === 'history' ? (
                    <>
                      <td>
                        {row.reviewedAt ? new Date(row.reviewedAt).toLocaleString() : '—'}
                        {row.reviewedBy ? (
                          <div className="admin-users__muted" style={{ fontSize: '0.75rem' }}>
                            by {row.reviewedBy}
                          </div>
                        ) : null}
                      </td>
                      <td>
                        {row.status === 'rejected' && row.rejectionReason ? (
                          <span className="field__error" style={{ fontSize: '0.85rem' }}>
                            {row.rejectionReason}
                          </span>
                        ) : (
                          <span className="admin-users__muted">—</span>
                        )}
                      </td>
                    </>
                  ) : (
                    <td>
                      {row.status === 'pending' ? (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="admin-users__addBtn"
                            style={{ fontSize: '0.8rem' }}
                            onClick={() => openApprove(row)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="admin-shell__logout"
                            style={{ fontSize: '0.8rem' }}
                            onClick={() => openReject(row)}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="admin-users__muted">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {approveId ? (
        <div
          className="admin-users__modalOverlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            className="auth__card"
            style={{ maxWidth: '22rem', width: '100%', position: 'relative' }}
          >
            <h2 id="approve-title" className="auth__title" style={{ fontSize: '1.1rem' }}>
              Approve listing
            </h2>
            <p className="admin-users__muted" style={{ marginBottom: '0.75rem' }}>
              Commission markup on seller base (default {defaultCommission}% from server config).
            </p>
            {approveError ? (
              <p className="auth__formError" role="alert">
                {approveError}
              </p>
            ) : null}
            <div className="field">
              <label className="field__label" htmlFor="comm-pct">
                Commission %
              </label>
              <input
                id="comm-pct"
                className="field__input"
                type="number"
                min={0}
                step="0.1"
                value={commissionInput}
                onChange={(e) => setCommissionInput(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn--gold"
                disabled={approveBusy}
                onClick={() => void confirmApprove()}
              >
                {approveBusy ? 'Saving…' : 'Confirm approve'}
              </button>
              <button
                type="button"
                className="admin-shell__logout"
                disabled={approveBusy}
                onClick={() => setApproveId(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {rejectId ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-title"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
            padding: '1rem',
          }}
        >
          <div
            className="auth__card"
            style={{ maxWidth: '22rem', width: '100%', position: 'relative' }}
          >
            <h2 id="reject-title" className="auth__title" style={{ fontSize: '1.1rem' }}>
              Reject listing
            </h2>
            {rejectError ? (
              <p className="auth__formError" role="alert">
                {rejectError}
              </p>
            ) : null}
            <div className="field">
              <label className="field__label" htmlFor="reject-reason">
                Reason (optional)
              </label>
              <textarea
                id="reject-reason"
                className="field__input"
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
              <button
                type="button"
                className="admin-shell__logout"
                disabled={rejectBusy}
                onClick={() => void confirmReject()}
              >
                {rejectBusy ? 'Saving…' : 'Confirm reject'}
              </button>
              <button
                type="button"
                className="btn btn--ghost"
                disabled={rejectBusy}
                onClick={() => setRejectId(null)}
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
