import { useCallback, useEffect, useState } from 'react'

import { apiUrl } from '../../apiBase'
import AdminMachineryCatalogPanel from './AdminMachineryCatalogPanel'

const DISTRICTS = [
  'Colombo',
  'Gampaha',
  'Kalutara',
  'Kandy',
  'Matale',
  'Nuwara Eliya',
  'Galle',
  'Matara',
  'Hambantota',
  'Jaffna',
  'Kilinochchi',
  'Mannar',
  'Vavuniya',
  'Mullaitivu',
  'Batticaloa',
  'Ampara',
  'Trincomalee',
  'Kurunegala',
  'Puttalam',
  'Anuradhapura',
  'Polonnaruwa',
  'Badulla',
  'Monaragala',
  'Ratnapura',
  'Kegalle',
] as const

type RentalCapacity = {
  units: number | null
  overlappingConsumers: number
  overlappingQuantity?: number
  districtConfigured: boolean
  districtAvailable: boolean
  atCap: boolean
  summaryLine: string
}

type MachineryRentalStats = {
  pendingRentals: number
  confirmedToday: number
  completedThisMonth: number
  activeEquipment: number
}

type RentalRow = {
  id: string
  equipmentId: string
  equipmentLabel: string
  startDate: string
  durationDays: number
  preferredTime: string
  district: string
  contactName: string
  phone: string
  email: string
  farmAddress: string
  notes: string
  status: string
  createdAt?: string
  user: { id: string; name: string; email: string } | null
  capacity: RentalCapacity | null
}

function statusLabel(raw: string) {
  switch (raw) {
    case 'pending':
      return 'Pending'
    case 'confirmed':
      return 'Confirmed'
    case 'completed':
      return 'Completed'
    case 'cancelled':
      return 'Cancelled'
    default:
      return raw
  }
}

function statusPillClass(raw: string) {
  switch (raw) {
    case 'pending':
      return 'services-request__statusBadge--pending'
    case 'confirmed':
      return 'services-request__statusBadge--assigned'
    case 'completed':
      return 'services-request__statusBadge--completed'
    case 'cancelled':
      return 'services-request__statusBadge--cancelled'
    default:
      return 'services-request__statusBadge--pending'
  }
}

function allowedNextStatuses(current: string): string[] {
  switch (current) {
    case 'pending':
      return ['confirmed', 'cancelled']
    case 'confirmed':
      return ['completed', 'cancelled']
    default:
      return []
  }
}

function capacityTableCell(cap: RentalCapacity | null | undefined) {
  if (!cap) {
    return <span className="admin-users__muted">—</span>
  }
  if (!cap.districtConfigured) {
    return (
      <span className="admin-users__muted" title={cap.summaryLine}>
        —
      </span>
    )
  }
  if (cap.units == null) {
    return (
      <span title={cap.summaryLine}>
        {cap.overlappingQuantity ?? cap.overlappingConsumers} units used
        <span className="admin-consultations__sub"> no cap</span>
      </span>
    )
  }
  return (
    <span className={cap.atCap ? 'admin-machinery__atCap' : undefined} title={cap.summaryLine}>
      {(cap.overlappingQuantity ?? cap.overlappingConsumers)}/{cap.units}
      {cap.atCap ? ' full' : ''}
    </span>
  )
}

export default function AdminMachineryRentals() {
  const [tab, setTab] = useState<'requests' | 'catalog'>('requests')

  const [requests, setRequests] = useState<RentalRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const limit = 20
  const [statusF, setStatusF] = useState('all')
  const [districtF, setDistrictF] = useState('all')
  const [searchF, setSearchF] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detail, setDetail] = useState<RentalRow | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [statusNext, setStatusNext] = useState('')
  const [patching, setPatching] = useState(false)

  const [stats, setStats] = useState<MachineryRentalStats | null>(null)

  const loadStats = useCallback(async () => {
    try {
      const res = await fetch(apiUrl('/api/admin/machinery-rental-stats'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as MachineryRentalStats | { message?: string } | null
      if (res.ok && data && 'pendingRentals' in data) setStats(data)
    } catch {
      /* ignore */
    }
  }, [])

  const loadRequests = useCallback(async () => {
    setError(null)
    setLoading(true)
    const qs = new URLSearchParams()
    qs.set('page', String(page))
    qs.set('limit', String(limit))
    if (statusF !== 'all') qs.set('status', statusF)
    if (districtF !== 'all') qs.set('district', districtF)
    if (searchF.trim()) qs.set('search', searchF.trim())
    try {
      const res = await fetch(apiUrl(`/api/admin/machinery-rental-requests?${qs}`), {
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as
        | { requests?: Partial<RentalRow>[]; total?: number; message?: string }
        | null
      if (!res.ok) {
        setError(data?.message || 'Could not load machinery rental requests.')
        setRequests([])
        setTotal(0)
        return
      }
      setRequests((data?.requests ?? []) as RentalRow[])
      setTotal(typeof data?.total === 'number' ? data.total : 0)
    } finally {
      setLoading(false)
    }
  }, [page, statusF, districtF, searchF])

  useEffect(() => {
    if (tab === 'requests') void loadRequests()
  }, [tab, loadRequests])

  useEffect(() => {
    if (tab === 'requests') void loadStats()
  }, [tab, loadStats])

  useEffect(() => {
    if (!detailId) {
      setDetail(null)
      setDetailError(null)
      setStatusNext('')
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/api/admin/machinery-rental-requests/${detailId}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as
          | { request?: Partial<RentalRow>; message?: string }
          | null
        if (cancelled) return
        if (!res.ok) {
          setDetailError(data?.message || 'Could not load request.')
          setDetail(null)
          return
        }
        const r = (data?.request ?? null) as RentalRow | null
        setDetail(r)
        const nextOpts = r ? allowedNextStatuses(r.status) : []
        setStatusNext(nextOpts[0] ?? '')
      } catch {
        if (!cancelled) setDetailError('Could not load request.')
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [detailId])

  async function applyStatus() {
    if (!detail || !statusNext) return
    setPatching(true)
    setDetailError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/machinery-rental-requests/${detail.id}`), {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: statusNext }),
      })
      const data = (await res.json().catch(() => null)) as
        | { request?: Partial<RentalRow>; message?: string }
        | null
      if (!res.ok) {
        setDetailError(data?.message || 'Could not update status.')
        return
      }
      const req = data?.request
      const st = req?.status
      if (st && req) {
        setDetail((d) =>
          d
            ? {
                ...d,
                ...req,
                user: d.user,
                capacity: req.capacity !== undefined ? (req.capacity as RentalCapacity | null) : d.capacity,
              }
            : d,
        )
        const nextOpts = allowedNextStatuses(st)
        setStatusNext(nextOpts[0] ?? '')
      }
      await Promise.all([loadRequests(), loadStats()])
    } finally {
      setPatching(false)
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  const nextOptions = detail ? allowedNextStatuses(detail.status) : []

  return (
    <div className="admin-consultations admin-machinery-management">
      <div className="admin-machinery__tabs" role="tablist" aria-label="Machinery management sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          className={`admin-machinery__tab${tab === 'requests' ? ' admin-machinery__tab--active' : ''}`}
          onClick={() => setTab('requests')}
        >
          Rental requests
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'catalog'}
          className={`admin-machinery__tab${tab === 'catalog' ? ' admin-machinery__tab--active' : ''}`}
          onClick={() => setTab('catalog')}
        >
          Catalog &amp; districts
        </button>
      </div>

      {tab === 'catalog' ? (
        <AdminMachineryCatalogPanel />
      ) : (
        <>
          <div className="admin-consultations__stats">
            <div className="admin-consultations__stat admin-consultations__stat--amber">
              <span className="admin-consultations__statLabel">Pending rentals</span>
              <span className="admin-consultations__statValue">{stats?.pendingRentals ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--blue">
              <span className="admin-consultations__statLabel">Confirmed today</span>
              <span className="admin-consultations__statValue">{stats?.confirmedToday ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--green">
              <span className="admin-consultations__statLabel">Completed this month</span>
              <span className="admin-consultations__statValue">{stats?.completedThisMonth ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--purple">
              <span className="admin-consultations__statLabel">Active catalog items</span>
              <span className="admin-consultations__statValue">{stats?.activeEquipment ?? 0}</span>
            </div>
          </div>

          {error ? <div className="admin-users__banner admin-users__banner--error">{error}</div> : null}

          {loading ? (
            <p className="admin-users__muted">Loading…</p>
          ) : (
            <>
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
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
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
                    <option value="all">All districts</option>
                    {DISTRICTS.map((d) => (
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
                    placeholder="Contact name, phone, email, address"
                    value={searchF}
                    onChange={(e) => {
                      setPage(1)
                      setSearchF(e.target.value)
                    }}
                  />
                </label>
              </div>

              <div className="admin-consultations__queueHead">
                <h2 className="admin-consultations__sectionTitle">Rental requests queue</h2>
              </div>

              <div className="admin-users__tableWrap admin-consultations__tableWrap">
                <table className="admin-users__table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Equipment</th>
                      <th>Start / duration</th>
                      <th>Capacity</th>
                      <th>Contact</th>
                      <th>District</th>
                      <th>Account</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {requests.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="admin-users__muted">
                          No rental requests yet.
                        </td>
                      </tr>
                    ) : (
                      requests.map((r) => (
                        <tr key={r.id}>
                          <td className="admin-consultations__mono">{r.id.slice(-8)}</td>
                          <td className="admin-consultations__clamp">{r.equipmentLabel}</td>
                          <td>
                            {r.startDate}
                            <div className="admin-consultations__sub">
                              {r.durationDays} day{r.durationDays === 1 ? '' : 's'} · {r.preferredTime}
                            </div>
                          </td>
                          <td>{capacityTableCell(r.capacity)}</td>
                          <td>
                            {r.contactName}
                            <div className="admin-consultations__sub">{r.phone}</div>
                            <div className="admin-consultations__sub">{r.email}</div>
                          </td>
                          <td>{r.district}</td>
                          <td>
                            {r.user ? (
                              <>
                                {r.user.name || '—'}
                                <div className="admin-consultations__sub">{r.user.email}</div>
                              </>
                            ) : (
                              <span className="admin-users__muted">—</span>
                            )}
                          </td>
                          <td>
                            <span className={`services-request__statusBadge ${statusPillClass(r.status)}`}>
                              {statusLabel(r.status)}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="admin-consultations__linkbtn"
                              onClick={() => setDetailId(r.id)}
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="admin-consultations__pager">
                <span>
                  Showing {from}-{to} of {total} requests
                </span>
                <div className="admin-consultations__pagerBtns">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}

      {detailId ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-machinery-detail-title"
          onClick={() => setDetailId(null)}
        >
          <div
            className="admin-consultations__modal admin-consultations__modal--wide"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="admin-machinery-detail-title">Rental request</h3>
            {detailLoading ? (
              <p className="admin-users__muted">Loading…</p>
            ) : detailError ? (
              <div className="admin-users__banner admin-users__banner--error">{detailError}</div>
            ) : detail ? (
              <>
                <div className="admin-consultations__detailGrid">
                  <div>
                    <strong>Equipment</strong>
                    <div>{detail.equipmentLabel}</div>
                    <div className="admin-consultations__mono admin-consultations__sub">{detail.equipmentId}</div>
                  </div>
                  <div>
                    <strong>Status</strong>
                    <div>
                      <span
                        className={`services-request__statusBadge ${statusPillClass(detail.status)}`}
                      >
                        {statusLabel(detail.status)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <strong>Start</strong>
                    <div>{detail.startDate}</div>
                  </div>
                  <div>
                    <strong>Duration</strong>
                    <div>
                      {detail.durationDays} day{detail.durationDays === 1 ? '' : 's'}
                    </div>
                  </div>
                  <div>
                    <strong>Preferred time</strong>
                    <div>{detail.preferredTime}</div>
                  </div>
                  <div>
                    <strong>District</strong>
                    <div>{detail.district}</div>
                  </div>
                  <div className="admin-machinery__capacityBlock">
                    <strong>Capacity (this window)</strong>
                    <div className="admin-users__muted">{detail.capacity?.summaryLine ?? '—'}</div>
                    {detail.capacity && detail.capacity.units != null ? (
                      <div className="admin-consultations__sub">
                        Confirmed units in use:{' '}
                        {detail.capacity.overlappingQuantity ?? detail.capacity.overlappingConsumers}; cap:{' '}
                        {detail.capacity.units}
                        {detail.capacity.atCap ? ' — at capacity' : ''}
                      </div>
                    ) : null}
                  </div>
                  <div>
                    <strong>Contact</strong>
                    <div>{detail.contactName}</div>
                    <div className="admin-consultations__sub">{detail.phone}</div>
                    <div className="admin-consultations__sub">{detail.email}</div>
                  </div>
                  <div>
                    <strong>Farm address</strong>
                    <div>{detail.farmAddress}</div>
                  </div>
                </div>
                {detail.notes?.trim() ? (
                  <p className="admin-users__muted">
                    <strong>Notes:</strong> {detail.notes}
                  </p>
                ) : null}
                {detail.user ? (
                  <p className="admin-users__muted">
                    Account: {detail.user.name} ({detail.user.email})
                  </p>
                ) : null}

                {nextOptions.length > 0 ? (
                  <div className="admin-machinery__statusRow">
                    <label className="admin-consultations__filter">
                      <span>Update status</span>
                      <select value={statusNext} onChange={(e) => setStatusNext(e.target.value)}>
                        {nextOptions.map((s) => (
                          <option key={s} value={s}>
                            {statusLabel(s)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="admin-consultations__export"
                      disabled={patching || !statusNext}
                      onClick={() => void applyStatus()}
                    >
                      {patching ? 'Saving…' : 'Apply'}
                    </button>
                  </div>
                ) : (
                  <p className="admin-users__muted">No further status changes allowed.</p>
                )}
              </>
            ) : null}
            <div className="admin-consultations__modalActions">
              <button type="button" onClick={() => setDetailId(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
