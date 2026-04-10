import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'
import {
  CATEGORY_SHORT,
  CONSULTATION_CATEGORIES,
  CONSULTATION_DISTRICTS,
  type ConsultRow,
  type ConsultationStats,
  type EligibleOfficerOption,
  consultationStatusLabel,
  serviceShort,
} from './consultationAdminShared'

export default function AdminConsultationRequests() {
  const [stats, setStats] = useState<ConsultationStats | null>(null)
  const [requests, setRequests] = useState<ConsultRow[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const limit = 10
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [statusF, setStatusF] = useState('all')
  const [districtF, setDistrictF] = useState('all')
  const [categoryF, setCategoryF] = useState('all')
  const [searchF, setSearchF] = useState('')

  const [viewRow, setViewRow] = useState<ConsultRow | null>(null)
  const [assignRow, setAssignRow] = useState<ConsultRow | null>(null)
  const [assignOfficerId, setAssignOfficerId] = useState('')
  const [assignBusy, setAssignBusy] = useState(false)
  const [eligibleAssignOfficers, setEligibleAssignOfficers] = useState<EligibleOfficerOption[]>([])
  const [assignEligibleLoading, setAssignEligibleLoading] = useState(false)
  const [assignEligibleError, setAssignEligibleError] = useState<string | null>(null)

  const [fieldsInstructions, setFieldsInstructions] = useState('')
  const [fieldsMeeting, setFieldsMeeting] = useState('')
  const [fieldsBusy, setFieldsBusy] = useState(false)
  const [viewDetailLoading, setViewDetailLoading] = useState(false)

  const loadStats = useCallback(async () => {
    const res = await fetch(apiUrl('/api/admin/consultation-stats'), { credentials: 'include' })
    const data = (await res.json().catch(() => null)) as ConsultationStats | { message?: string } | null
    if (res.ok && data && 'pendingRequests' in data) setStats(data)
  }, [])

  const loadRequests = useCallback(async () => {
    setError(null)
    const qs = new URLSearchParams()
    qs.set('page', String(page))
    qs.set('limit', String(limit))
    if (statusF !== 'all') {
      qs.set('status', statusF === 'assigned' ? 'assigned_group' : statusF)
    }
    if (districtF !== 'all') qs.set('district', districtF)
    if (categoryF !== 'all') qs.set('category', categoryF)
    if (searchF.trim()) qs.set('search', searchF.trim())
    const res = await fetch(apiUrl(`/api/admin/consultation-requests?${qs}`), {
      credentials: 'include',
    })
    const data = (await res.json().catch(() => null)) as
      | { requests?: ConsultRow[]; total?: number; message?: string }
      | null
    if (!res.ok) {
      setError(data?.message || 'Could not load requests.')
      setRequests([])
      return
    }
    setRequests(data?.requests ?? [])
    setTotal(typeof data?.total === 'number' ? data.total : 0)
  }, [page, statusF, districtF, categoryF, searchF])

  const refreshMeta = useCallback(async () => {
    setLoading(true)
    await loadStats()
    setLoading(false)
  }, [loadStats])

  useEffect(() => {
    void refreshMeta()
  }, [refreshMeta])

  useEffect(() => {
    void loadRequests()
  }, [loadRequests])

  useEffect(() => {
    if (!assignRow) {
      setEligibleAssignOfficers([])
      setAssignEligibleError(null)
      setAssignEligibleLoading(false)
      return
    }
    let cancelled = false
    setAssignEligibleLoading(true)
    setAssignEligibleError(null)
    void (async () => {
      try {
        const res = await fetch(
          apiUrl(`/api/admin/consultation-requests/${assignRow.id}/eligible-officers`),
          { credentials: 'include' },
        )
        const data = (await res.json().catch(() => null)) as
          | { officers?: EligibleOfficerOption[]; message?: string }
          | null
        if (cancelled) return
        if (!res.ok) {
          setEligibleAssignOfficers([])
          setAssignEligibleError(data?.message || 'Could not load eligible officers.')
          return
        }
        setEligibleAssignOfficers(data?.officers ?? [])
      } catch {
        if (!cancelled) {
          setEligibleAssignOfficers([])
          setAssignEligibleError('Could not load eligible officers.')
        }
      } finally {
        if (!cancelled) setAssignEligibleLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [assignRow])

  useEffect(() => {
    if (assignEligibleLoading || eligibleAssignOfficers.length === 0) return
    if (assignOfficerId && !eligibleAssignOfficers.some((o) => o.id === assignOfficerId)) {
      setAssignOfficerId('')
    }
  }, [eligibleAssignOfficers, assignOfficerId, assignEligibleLoading])

  async function exportCsv() {
    const qs = new URLSearchParams()
    if (statusF !== 'all') qs.set('status', statusF === 'assigned' ? 'assigned_group' : statusF)
    if (districtF !== 'all') qs.set('district', districtF)
    if (categoryF !== 'all') qs.set('category', categoryF)
    if (searchF.trim()) qs.set('search', searchF.trim())
    const res = await fetch(apiUrl(`/api/admin/consultation-requests/export.csv?${qs}`), {
      credentials: 'include',
    })
    if (!res.ok) return
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'consultation-requests.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function patchAssign(reassign: boolean) {
    if (!assignRow || !assignOfficerId) return
    setAssignBusy(true)
    setError(null)
    try {
      const path = reassign ? 'reassign' : 'assign'
      const res = await fetch(
        apiUrl(`/api/admin/consultation-requests/${assignRow.id}/${path}`),
        {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ officerId: assignOfficerId }),
        },
      )
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Assignment failed.')
        return
      }
      setAssignRow(null)
      setAssignOfficerId('')
      await Promise.all([loadRequests(), loadStats()])
    } finally {
      setAssignBusy(false)
    }
  }

  async function patchStatus(id: string, action: 'start' | 'complete') {
    setError(null)
    const res = await fetch(apiUrl(`/api/admin/consultation-requests/${id}/${action}`), {
      method: 'PATCH',
      credentials: 'include',
    })
    const data = (await res.json().catch(() => null)) as { message?: string } | null
    if (!res.ok) {
      setError(data?.message || 'Update failed.')
      return
    }
    await Promise.all([loadRequests(), loadStats()])
  }

  async function saveFields(e: FormEvent) {
    e.preventDefault()
    if (!viewRow) return
    setFieldsBusy(true)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/consultation-requests/${viewRow.id}/fields`), {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          officerInstructions: fieldsInstructions,
          meetingUrl: fieldsMeeting,
        }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Save failed.')
        return
      }
      await loadRequests()
      setViewRow((r) =>
        r
          ? {
              ...r,
              officerInstructions: fieldsInstructions,
              meetingUrl: fieldsMeeting,
            }
          : null,
      )
    } finally {
      setFieldsBusy(false)
    }
  }

  async function openView(r: ConsultRow) {
    setViewRow(r)
    setFieldsInstructions(r.officerInstructions || '')
    setFieldsMeeting(r.meetingUrl || '')
    setViewDetailLoading(true)
    try {
      const res = await fetch(apiUrl(`/api/admin/consultation-requests/${r.id}`), {
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { request?: ConsultRow } | null
      if (res.ok && data?.request) {
        const req = data.request
        setViewRow((prev) =>
          prev && prev.id === r.id
            ? {
                ...prev,
                documents: req.documents ?? [],
              }
            : prev,
        )
      }
    } finally {
      setViewDetailLoading(false)
    }
  }

  async function downloadAdminDoc(requestId: string, docId: string, name: string) {
    try {
      const res = await fetch(
        apiUrl(`/api/admin/consultation-requests/${requestId}/documents/${docId}/file`),
        { credentials: 'include' },
      )
      if (!res.ok) return
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      /* ignore */
    }
  }

  function openAssign(r: ConsultRow, reassign: boolean) {
    setAssignRow(r)
    setAssignOfficerId(reassign && r.assignedOfficerId ? r.assignedOfficerId : '')
  }

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  return (
    <>
      {error ? <div className="admin-users__banner admin-users__banner--error">{error}</div> : null}

      {loading ? (
        <p className="admin-users__muted">Loading…</p>
      ) : (
        <>
          <div className="admin-consultations__stats">
            <div className="admin-consultations__stat admin-consultations__stat--amber">
              <span className="admin-consultations__statLabel">Pending requests</span>
              <span className="admin-consultations__statValue">{stats?.pendingRequests ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--blue">
              <span className="admin-consultations__statLabel">Assigned today</span>
              <span className="admin-consultations__statValue">{stats?.assignedToday ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--green">
              <span className="admin-consultations__statLabel">Completed this month</span>
              <span className="admin-consultations__statValue">{stats?.completedThisMonth ?? 0}</span>
            </div>
            <div className="admin-consultations__stat admin-consultations__stat--purple">
              <span className="admin-consultations__statLabel">Active officers</span>
              <span className="admin-consultations__statValue">{stats?.activeOfficers ?? 0}</span>
            </div>
          </div>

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
                <option value="assigned">Assigned</option>
                <option value="in_progress">In progress</option>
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
                {CONSULTATION_DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-consultations__filter">
              <span>Category</span>
              <select
                value={categoryF}
                onChange={(e) => {
                  setPage(1)
                  setCategoryF(e.target.value)
                }}
              >
                <option value="all">All categories</option>
                {CONSULTATION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="admin-consultations__filter admin-consultations__filter--grow">
              <span>Search</span>
              <input
                type="search"
                placeholder="Farmer name, phone, email"
                value={searchF}
                onChange={(e) => {
                  setPage(1)
                  setSearchF(e.target.value)
                }}
              />
            </label>
          </div>

          <div className="admin-consultations__queueHead">
            <h2 className="admin-consultations__sectionTitle">Service requests queue</h2>
            <button type="button" className="admin-consultations__export" onClick={() => void exportCsv()}>
              Export to CSV
            </button>
          </div>

          <div className="admin-users__tableWrap admin-consultations__tableWrap">
            <table className="admin-users__table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Date</th>
                  <th>Farmer</th>
                  <th>District</th>
                  <th>Category</th>
                  <th>Type</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Officer</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="admin-consultations__mono">{r.id.slice(-8)}</td>
                    <td>
                      {r.date}
                      <div className="admin-consultations__sub">{r.timeSlot}</div>
                    </td>
                    <td>
                      {r.contactName}
                      <div className="admin-consultations__sub">{r.phone}</div>
                    </td>
                    <td>{r.district}</td>
                    <td className="admin-consultations__clamp">{r.category}</td>
                    <td>{serviceShort(r.serviceType)}</td>
                    <td>
                      <span
                        className={
                          r.urgentPestOutbreak
                            ? 'admin-consultations__prio admin-consultations__prio--urgent'
                            : 'admin-consultations__prio'
                        }
                      >
                        {r.urgentPestOutbreak ? 'Urgent' : 'Normal'}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`admin-consultations__st admin-consultations__st--${r.rawStatus === 'in_review' ? 'assigned' : r.rawStatus}`}
                      >
                        {consultationStatusLabel(r.rawStatus)}
                      </span>
                    </td>
                    <td>{r.assignedAgentName || '—'}</td>
                    <td>
                      <div className="admin-consultations__rowActions">
                        {r.rawStatus === 'pending' ? (
                          <button
                            type="button"
                            className="admin-consultations__linkbtn"
                            onClick={() => openAssign(r, false)}
                          >
                            Assign
                          </button>
                        ) : null}
                        {['assigned', 'in_review', 'in_progress'].includes(r.rawStatus) ? (
                          <button
                            type="button"
                            className="admin-consultations__linkbtn"
                            onClick={() => openAssign(r, true)}
                          >
                            Reassign
                          </button>
                        ) : null}
                        {r.rawStatus === 'assigned' || r.rawStatus === 'in_review' ? (
                          <button
                            type="button"
                            className="admin-consultations__linkbtn"
                            onClick={() => void patchStatus(r.id, 'start')}
                          >
                            Start
                          </button>
                        ) : null}
                        {r.rawStatus === 'in_progress' ||
                        r.rawStatus === 'assigned' ||
                        r.rawStatus === 'in_review' ? (
                          <button
                            type="button"
                            className="admin-consultations__linkbtn"
                            onClick={() => void patchStatus(r.id, 'complete')}
                          >
                            Complete
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="admin-consultations__linkbtn"
                          onClick={() => void openView(r)}
                        >
                          {r.rawStatus === 'completed' ? 'View report' : 'View'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="admin-consultations__pager">
            <span>
              Showing {from}-{to} of {total} requests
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
        </>
      )}

      {assignRow ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal
          onClick={() => !assignBusy && setAssignRow(null)}
        >
          <div className="admin-consultations__modal" onClick={(e) => e.stopPropagation()}>
            <h3>Assign officer</h3>
            <p className="admin-users__muted">
              {assignRow.contactName} · {assignRow.district} · {serviceShort(assignRow.serviceType)} ·{' '}
              {CATEGORY_SHORT[assignRow.category] ?? assignRow.category}
            </p>
            <div className="admin-consultations__filter">
              <span>Officer</span>
              {assignEligibleLoading ? (
                <p className="admin-users__muted">Loading officers…</p>
              ) : assignEligibleError ? (
                <p className="admin-users__muted">{assignEligibleError}</p>
              ) : eligibleAssignOfficers.length === 0 ? (
                <p className="admin-users__muted">
                  No officer has capacity or a free slot for this date and time. Ask the farmer to pick another slot
                  or adjust officer districts, specializations, or limits.
                </p>
              ) : (
                <select value={assignOfficerId} onChange={(e) => setAssignOfficerId(e.target.value)}>
                  <option value="">Select…</option>
                  {eligibleAssignOfficers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({o.availability}) — {o.openRequestCount}/{o.maxConcurrentRequests} open
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="admin-consultations__modalActions">
              <button type="button" onClick={() => setAssignRow(null)} disabled={assignBusy}>
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  assignBusy ||
                  assignEligibleLoading ||
                  !!assignEligibleError ||
                  eligibleAssignOfficers.length === 0 ||
                  !assignOfficerId
                }
                onClick={() => void patchAssign(assignRow.rawStatus !== 'pending')}
              >
                {assignBusy ? 'Saving…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {viewRow ? (
        <div className="admin-consultations__overlay" role="dialog" aria-modal onClick={() => setViewRow(null)}>
          <div
            className="admin-consultations__modal admin-consultations__modal--wide"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Request detail</h3>
            <div className="admin-consultations__detailGrid">
              <div>
                <p>
                  <strong>Farmer:</strong> {viewRow.contactName}
                </p>
                <p>
                  <strong>When:</strong> {viewRow.date} · {viewRow.timeSlot}
                </p>
                <p>
                  <strong>Address:</strong> {viewRow.email} / {viewRow.phone}
                </p>
              </div>
              <div>
                <p>
                  <strong>Status:</strong> {consultationStatusLabel(viewRow.rawStatus)}
                </p>
                <p>
                  <strong>Officer:</strong> {viewRow.assignedAgentName || '—'}
                </p>
              </div>
            </div>
            {viewRow.serviceType === 'Onsite visit' ? (
              <div className="admin-consultations__farmerDocs">
                <p>
                  <strong>Farmer documents</strong>
                </p>
                {viewDetailLoading ? (
                  <p className="admin-users__muted">Loading…</p>
                ) : viewRow.documents?.length ? (
                  <ul className="admin-consultations__docList">
                    {viewRow.documents.map((doc) => (
                      <li key={doc.id}>
                        <button
                          type="button"
                          className="admin-consultations__linkbtn"
                          onClick={() => void downloadAdminDoc(viewRow.id, doc.id, doc.originalName)}
                        >
                          {doc.originalName}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="admin-users__muted">No files uploaded yet.</p>
                )}
              </div>
            ) : null}
            <form onSubmit={saveFields}>
              <label className="admin-consultations__filter">
                <span>Instructions for farmer</span>
                <textarea
                  rows={3}
                  value={fieldsInstructions}
                  onChange={(e) => setFieldsInstructions(e.target.value)}
                />
              </label>
              <label className="admin-consultations__filter">
                <span>Meeting URL (online)</span>
                <input
                  type="url"
                  value={fieldsMeeting}
                  onChange={(e) => setFieldsMeeting(e.target.value)}
                  placeholder="https://…"
                />
              </label>
              <div className="admin-consultations__modalActions">
                <button type="button" onClick={() => setViewRow(null)}>
                  Close
                </button>
                <button type="submit" disabled={fieldsBusy}>
                  {fieldsBusy ? 'Saving…' : 'Save fields'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
