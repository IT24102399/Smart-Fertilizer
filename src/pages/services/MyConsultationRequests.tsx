import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import {
  CATEGORY_SHORT,
  ServiceRequestsHubNav,
  canCancel,
  formatCategoryShort,
  formatServiceTypeShort,
  formatTableDate,
  statusDisplay,
  type ConsultationRequestRow,
  type RequestDetail,
} from './serviceRequestsShared'

export default function MyConsultationRequests() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [consultationLoadError, setConsultationLoadError] = useState<string | null>(null)
  const [requests, setRequests] = useState<ConsultationRequestRow[]>([])
  const [viewId, setViewId] = useState<string | null>(null)
  const [detail, setDetail] = useState<RequestDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [cancellingId, setCancellingId] = useState<string | null>(null)
  const [uploadBusy, setUploadBusy] = useState(false)
  const [docChecks, setDocChecks] = useState({ a: false, b: false, c: false })
  const [visitChecks, setVisitChecks] = useState({ a: false, b: false, c: false, d: false })
  const [officerContactOpen, setOfficerContactOpen] = useState(false)

  const loadRequests = useCallback(async () => {
    setError(null)
    setConsultationLoadError(null)
    try {
      const cRes = await fetch(apiUrl('/api/services/consultation-requests'), { credentials: 'include' })
      const cData = (await cRes.json().catch(() => null)) as
        | { requests?: ConsultationRequestRow[]; message?: string }
        | null

      if (cRes.ok && Array.isArray(cData?.requests)) {
        setRequests(cData.requests)
      } else {
        setRequests([])
        setConsultationLoadError(cData?.message || 'Could not load consultation requests.')
      }
    } catch {
      setError('Could not load your consultation requests.')
      setRequests([])
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await loadRequests()
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [loadRequests])

  useEffect(() => {
    if (!viewId) {
      setDetail(null)
      setDetailError(null)
      setOfficerContactOpen(false)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/api/services/consultation-requests/${viewId}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as
          | { request?: RequestDetail; message?: string }
          | null
        if (cancelled) return
        if (!res.ok) {
          setDetailError(data?.message || 'Could not load details.')
          setDetail(null)
          return
        }
        setDetail(data?.request ?? null)
      } catch {
        if (!cancelled) setDetailError('Could not load details.')
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [viewId])

  useEffect(() => {
    if (!viewId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (officerContactOpen) {
        setOfficerContactOpen(false)
      } else {
        setViewId(null)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewId, officerContactOpen])

  async function onCancel(id: string) {
    if (!canCancel(requests.find((r) => r.id === id)?.status ?? '')) return
    if (!window.confirm('Cancel this service request?')) return
    setCancellingId(id)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/services/consultation-requests/${id}/cancel`), {
        method: 'PATCH',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Could not cancel request.')
        return
      }
      await loadRequests()
      setViewId(null)
    } catch {
      setError('Could not cancel request.')
    } finally {
      setCancellingId(null)
    }
  }

  async function onUploadFile(requestId: string, file: File) {
    setUploadBusy(true)
    setDetailError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch(apiUrl(`/api/services/consultation-requests/${requestId}/documents`), {
        method: 'POST',
        credentials: 'include',
        body: fd,
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setDetailError(data?.message || 'Upload failed.')
        return
      }
      const res2 = await fetch(apiUrl(`/api/services/consultation-requests/${requestId}`), {
        credentials: 'include',
      })
      const data2 = (await res2.json().catch(() => null)) as { request?: RequestDetail } | null
      if (res2.ok && data2?.request) setDetail(data2.request)
    } catch {
      setDetailError('Upload failed.')
    } finally {
      setUploadBusy(false)
    }
  }

  async function downloadDoc(requestId: string, docId: string, name: string) {
    try {
      const res = await fetch(
        apiUrl(`/api/services/consultation-requests/${requestId}/documents/${docId}/file`),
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

  const d = detail

  return (
    <div className="services-request">
      <div className="services-request__myRequests">
        <div className="services-request__card">
          <ServiceRequestsHubNav />
          <h2 className="services-request__requestsTableTitle">My consultation requests</h2>
          <div className="services-request__requestsTableRule" aria-hidden />
          <p className="services-request__emptyLead">
            Consultation bookings you submit are saved to your account.{' '}
            <Link to="/services/my-machinery-rentals" className="services-request__inlineLink">
              View machinery rental requests
            </Link>
            .
          </p>

          {loading ? (
            <p className="services-request__listHint">Loading…</p>
          ) : error ? (
            <div className="services-request__alert services-request__alert--error">{error}</div>
          ) : requests.length === 0 ? (
            <div className="services-request__empty" role="status">
              {consultationLoadError ? (
                <div className="services-request__alert services-request__alert--error">{consultationLoadError}</div>
              ) : null}
              <div className="services-request__emptyIcon" aria-hidden>
                <svg viewBox="0 0 48 48" width={48} height={48} fill="none">
                  <circle cx={24} cy={24} r={22} stroke="currentColor" strokeWidth={1.5} opacity={0.35} />
                  <path
                    d="M16 22h16M16 28h12"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    opacity={0.5}
                  />
                </svg>
              </div>
              <p className="services-request__emptyTitle">No consultation requests</p>
              <p className="services-request__emptyText">Book a consultation to see it listed here.</p>
              <Link to="/services/consultation" className="btn btn--gold btn--lg">
                Request consultation
              </Link>
            </div>
          ) : (
            <div className="services-request__requestsTableWrap">
              {consultationLoadError ? (
                <div className="services-request__alert services-request__alert--error">{consultationLoadError}</div>
              ) : null}
              <table className="services-request__requestsTable">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Category</th>
                    <th scope="col">Service type</th>
                    <th scope="col">Assigned agent</th>
                    <th scope="col">Status</th>
                    <th scope="col">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((r) => {
                    const { label, badge } = statusDisplay(r.status)
                    const agent = (r.assignedAgentName ?? '').trim()
                    return (
                      <tr key={r.id}>
                        <td>{formatTableDate(r)}</td>
                        <td>{formatCategoryShort(r.category)}</td>
                        <td>{formatServiceTypeShort(r.serviceType)}</td>
                        <td>{agent || '—'}</td>
                        <td>
                          <span className={`services-request__statusBadge services-request__statusBadge--${badge}`}>
                            {label}
                          </span>
                        </td>
                        <td>
                          <div className="services-request__tableActions">
                            <button
                              type="button"
                              className="services-request__tableActionLink"
                              onClick={() => setViewId(r.id)}
                            >
                              View
                            </button>
                            {canCancel(r.status) ? (
                              <button
                                type="button"
                                className="services-request__tableActionLink services-request__tableActionLink--danger"
                                disabled={cancellingId === r.id}
                                onClick={() => onCancel(r.id)}
                              >
                                {cancellingId === r.id ? 'Cancelling…' : 'Cancel'}
                              </button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {viewId ? (
        <>
        <div
          className="services-request__modalOverlay services-request__modalOverlay--detail"
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-request-detail-title"
          onClick={() => {
            setOfficerContactOpen(false)
            setViewId(null)
          }}
        >
          <div
            className="services-request__modal services-request__modal--detail services-request__modal--consultation"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="services-request__modalHeader">
              <h3 id="service-request-detail-title" className="services-request__modalTitle">
                Request details
              </h3>
              <button
                type="button"
                className="services-request__modalClose"
                aria-label="Close"
                onClick={() => {
                  setOfficerContactOpen(false)
                  setViewId(null)
                }}
              >
                ×
              </button>
            </div>
            {detailLoading ? (
              <p className="services-request__listHint">Loading details…</p>
            ) : detailError ? (
              <div className="services-request__alert services-request__alert--error">{detailError}</div>
            ) : d ? (
                <div className="services-request__detailRich services-request__detailRich--consultation">
                  <div className="services-request__detailCol">
                  <div className="services-request__detailCard">
                    <h4 className="services-request__detailCardTitle">Request information</h4>
                    <ul className="services-request__detailListPlain">
                      <li>
                        <strong>Date</strong> {d.date}
                      </li>
                      <li>
                        <strong>Time</strong> {d.timeSlot}
                      </li>
                      <li>
                        <strong>Category</strong> {formatCategoryShort(d.category)}
                      </li>
                      <li>
                        <strong>Service type</strong> {d.serviceType}
                      </li>
                      <li>
                        <strong>District</strong> {d.district}
                      </li>
                      <li>
                        <strong>Status</strong>{' '}
                        <span
                          className={`services-request__statusBadge services-request__statusBadge--${statusDisplay(d.status).badge}`}
                        >
                          {statusDisplay(d.status).label}
                        </span>
                      </li>
                    </ul>
                  </div>

                  {d.officer ? (
                    <div className="services-request__detailCard services-request__detailCard--officer">
                      <h4 className="services-request__detailCardTitle">Assigned agricultural officer</h4>
                      <p className="services-request__detailP">
                        <strong>Name</strong> {d.officer.name}
                      </p>
                      <p className="services-request__detailP">
                        <strong>Contact</strong>{' '}
                        <a href={`tel:${d.officer.phone.replace(/\s/g, '')}`}>{d.officer.phone}</a>
                      </p>
                      {d.officer.email ? (
                        <p className="services-request__detailP">
                          <strong>Email</strong>{' '}
                          <a href={`mailto:${d.officer.email}`}>{d.officer.email}</a>
                        </p>
                      ) : null}
                      <p className="services-request__detailP">
                        <strong>Specialization</strong>{' '}
                        {d.officer.specializations?.length
                          ? d.officer.specializations.map((c) => CATEGORY_SHORT[c] ?? c).join(', ')
                          : '—'}
                      </p>
                    </div>
                  ) : null}

                  <div className="services-request__detailCard services-request__detailCard--instructions">
                    <h4 className="services-request__detailCardTitle">Instructions from officer</h4>
                    <p className="services-request__detailInstructions">
                      {d.officerInstructions.trim()
                        ? d.officerInstructions
                        : "[ Officer's instructions will appear here once shared by the team. ]"}
                    </p>
                  </div>

                  {d.serviceType === 'Online service' ? (
                    <div className="services-request__detailCard services-request__detailCard--meeting">
                      <h4 className="services-request__detailCardTitle">Online meeting</h4>
                      <p className="services-request__detailHint">(For online services)</p>
                      {d.meetingUrl.trim() ? (
                        <>
                          <p className="services-request__detailP">
                            <a href={d.meetingUrl} target="_blank" rel="noreferrer">
                              {d.meetingUrl}
                            </a>
                          </p>
                          <a className="btn btn--gold btn--sm" href={d.meetingUrl} target="_blank" rel="noreferrer">
                            Join meeting
                          </a>
                        </>
                      ) : (
                        <p className="services-request__detailHint">Meeting link will appear here when provided.</p>
                      )}
                    </div>
                  ) : null}
                </div>

                <div className="services-request__detailCol">
                  {d.serviceType === 'Onsite visit' ? (
                    <>
                      <div className="services-request__detailCard services-request__detailCard--docs">
                        <h4 className="services-request__detailCardTitle">Document submission</h4>
                        <p>Please upload helpful documents:</p>
                        <ul className="services-request__checkList">
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={docChecks.a}
                                onChange={(e) => setDocChecks((c) => ({ ...c, a: e.target.checked }))}
                              />{' '}
                              Soil sample photos
                            </label>
                          </li>
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={docChecks.b}
                                onChange={(e) => setDocChecks((c) => ({ ...c, b: e.target.checked }))}
                              />{' '}
                              Farm location map
                            </label>
                          </li>
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={docChecks.c}
                                onChange={(e) => setDocChecks((c) => ({ ...c, c: e.target.checked }))}
                              />{' '}
                              Previous test reports (if available)
                            </label>
                          </li>
                        </ul>
                        <label className="services-request__uploadZone">
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            disabled={uploadBusy || ['completed', 'cancelled'].includes(d.rawStatus)}
                            onChange={(e) => {
                              const f = e.target.files?.[0]
                              e.target.value = ''
                              if (f) void onUploadFile(d.id, f)
                            }}
                          />
                          <span>{uploadBusy ? 'Uploading…' : 'Drag & drop or click to upload (images or PDF)'}</span>
                        </label>
                        {['completed', 'cancelled'].includes(d.rawStatus) ? (
                          <p className="services-request__detailHint">Uploads are closed for completed or cancelled visits.</p>
                        ) : null}
                        {d.documents.length ? (
                          <ul className="services-request__uploadedList">
                            {d.documents.map((doc) => (
                              <li key={doc.id}>
                                <button
                                  type="button"
                                  className="services-request__tableActionLink"
                                  onClick={() => void downloadDoc(d.id, doc.id, doc.originalName)}
                                >
                                  {doc.originalName}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>

                      <div className="services-request__detailCard services-request__detailCard--visit">
                        <h4 className="services-request__detailCardTitle">Pre-visit checklist</h4>
                        <p className="services-request__detailHint">(For onsite visits)</p>
                        <ul className="services-request__checkList">
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={visitChecks.a}
                                onChange={(e) => setVisitChecks((c) => ({ ...c, a: e.target.checked }))}
                              />{' '}
                              Ensure farm location is accessible.
                            </label>
                          </li>
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={visitChecks.b}
                                onChange={(e) => setVisitChecks((c) => ({ ...c, b: e.target.checked }))}
                              />{' '}
                              Be available at the scheduled time.
                            </label>
                          </li>
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={visitChecks.c}
                                onChange={(e) => setVisitChecks((c) => ({ ...c, c: e.target.checked }))}
                              />{' '}
                              Keep relevant documents ready.
                            </label>
                          </li>
                          <li>
                            <label>
                              <input
                                type="checkbox"
                                checked={visitChecks.d}
                                onChange={(e) => setVisitChecks((c) => ({ ...c, d: e.target.checked }))}
                              />{' '}
                              Prepare questions for the officer.
                            </label>
                          </li>
                        </ul>
                      </div>
                    </>
                  ) : null}

                </div>
                <div className="services-request__detailFooter services-request__detailFooter--consultation">
                  {canCancel(d.rawStatus) ? (
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={cancellingId === d.id}
                      onClick={() => onCancel(d.id)}
                    >
                      Cancel request
                    </button>
                  ) : null}
                  {d.officer ? (
                    <button
                      type="button"
                      className="btn btn--outline btn--sm"
                      onClick={() => setOfficerContactOpen(true)}
                    >
                      Contact officer
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
        {officerContactOpen && d?.officer ? (
          <div
            className="services-request__modalOverlay services-request__officerContactOverlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="officer-contact-title"
            onClick={() => setOfficerContactOpen(false)}
          >
            <div
              className="services-request__modal services-request__officerContactPanel"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="services-request__modalHeader">
                <h3 id="officer-contact-title" className="services-request__modalTitle">
                  Contact officer
                </h3>
                <button
                  type="button"
                  className="services-request__modalClose"
                  aria-label="Close"
                  onClick={() => setOfficerContactOpen(false)}
                >
                  ×
                </button>
              </div>
              <div className="services-request__officerContactBody">
                <p className="services-request__officerContactName">{d.officer.name}</p>
                <dl className="services-request__officerContactDl">
                  <dt>Phone</dt>
                  <dd>
                    <a href={`tel:${d.officer.phone.replace(/\s/g, '')}`}>{d.officer.phone}</a>
                  </dd>
                  <dt>Email</dt>
                  <dd>
                    {d.officer.email ? (
                      <a href={`mailto:${d.officer.email}`}>{d.officer.email}</a>
                    ) : (
                      '—'
                    )}
                  </dd>
                </dl>
                <button
                  type="button"
                  className="btn btn--gold btn--sm services-request__officerContactDone"
                  onClick={() => setOfficerContactOpen(false)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        ) : null}
        </>
      ) : null}
    </div>
  )
}
