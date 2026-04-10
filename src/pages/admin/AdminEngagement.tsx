import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'

type Tab = 'feedback' | 'inquiries' | 'reviews'

const FEEDBACK_STATUSES = ['submitted', 'read'] as const
const INQUIRY_STATUSES = ['open', 'resolved'] as const
const REVIEW_STATUSES = ['pending', 'published', 'hidden'] as const

type FeedbackRow = {
  id: string
  userName: string
  userEmail: string
  topic: string
  subject: string
  message: string
  status: string
  adminNote: string
  createdAt?: string
}

type InquiryRow = {
  id: string
  userName: string
  userEmail: string
  category: string
  subject: string
  message: string
  status: string
  adminReply: string
  internalNote: string
  createdAt?: string
}

type ReviewRow = {
  id: string
  userName: string
  userEmail: string
  rating: number
  title: string
  message: string
  status: string
  adminNote: string
  createdAt?: string
}

function formatDate(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString()
  } catch {
    return iso
  }
}

function clip(s: string, n: number) {
  const t = s.trim()
  return t.length <= n ? t : `${t.slice(0, n)}…`
}

const FEEDBACK_TOPIC_OPTIONS = [
  { value: 'fertilizers_products', label: 'Fertilizers, seeds & agri products' },
  { value: 'delivery_logistics', label: 'Delivery, orders & logistics' },
  { value: 'machinery_rental', label: 'Machinery & equipment rental' },
  { value: 'agri_consultation', label: 'Agricultural consultation services' },
  { value: 'billing_payments', label: 'Billing, payments & refunds' },
  { value: 'website_app', label: 'Website or mobile app' },
  { value: 'general', label: 'General / other' },
  { value: 'suggestion', label: 'Idea or suggestion' },
  { value: 'bug', label: 'Bug, error, or broken feature' },
  { value: 'complaint', label: 'Complaint / escalation' },
] as const

const FEEDBACK_TOPIC_LABELS: Record<string, string> = Object.fromEntries(
  FEEDBACK_TOPIC_OPTIONS.map((o) => [o.value, o.label]),
)
FEEDBACK_TOPIC_LABELS.feedback = 'General feedback (legacy)'

const INQUIRY_CATEGORY_OPTIONS = [
  { value: 'fertilizers_products', label: 'Fertilizers, seeds & products' },
  { value: 'orders_delivery', label: 'Orders & delivery' },
  { value: 'machinery_rental', label: 'Machinery rental' },
  { value: 'agri_consultation', label: 'Consultation services' },
  { value: 'billing_payments', label: 'Payments & refunds' },
  { value: 'account_security', label: 'Account, login & security' },
  { value: 'website_app', label: 'Website or app help' },
  { value: 'seller_partner', label: 'Seller / partner program' },
  { value: 'other', label: 'Something else' },
] as const

function feedbackTopicLabel(value: string) {
  return FEEDBACK_TOPIC_LABELS[value] ?? value.replace(/_/g, ' ')
}

function feedbackStatusLabel(status: string) {
  if (status === 'read' || status === 'archived') return 'Reviewed'
  return 'Submitted'
}

function inquiryCategoryLabel(value: string) {
  return INQUIRY_CATEGORY_OPTIONS.find((o) => o.value === value)?.label ?? value.replace(/_/g, ' ')
}

function stars(n: number) {
  const r = Math.min(5, Math.max(0, Math.floor(Number(n))))
  if (r <= 0) return '☆'.repeat(5)
  return '★'.repeat(r) + '☆'.repeat(5 - r)
}

function engagementPillClass(kind: Tab, status: string) {
  const base = 'admin-consultations__st'
  if (kind === 'feedback') {
    if (status === 'submitted') return `${base} admin-consultations__st--pending`
    if (status === 'read' || status === 'archived') return `${base} admin-consultations__st--completed`
    return `${base} admin-consultations__st--cancelled`
  }
  if (kind === 'inquiries') {
    if (status === 'open') return `${base} admin-consultations__st--pending`
    if (status === 'resolved') return `${base} admin-consultations__st--completed`
    return `${base} admin-consultations__st--cancelled`
  }
  if (status === 'pending') return `${base} admin-consultations__st--pending`
  if (status === 'published') return `${base} admin-consultations__st--completed`
  return `${base} admin-consultations__st--cancelled`
}

export default function AdminEngagement() {
  const [tab, setTab] = useState<Tab>('feedback')
  const [page, setPage] = useState(1)
  const limit = 20
  const [statusF, setStatusF] = useState('all')

  const [feedbackItems, setFeedbackItems] = useState<FeedbackRow[]>([])
  const [inquiryItems, setInquiryItems] = useState<InquiryRow[]>([])
  const [reviewItems, setReviewItems] = useState<ReviewRow[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [detailId, setDetailId] = useState<string | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [fbDetail, setFbDetail] = useState<FeedbackRow | null>(null)
  const [inqDetail, setInqDetail] = useState<InquiryRow | null>(null)
  const [revDetail, setRevDetail] = useState<ReviewRow | null>(null)

  const [fbStatus, setFbStatus] = useState('')
  const [fbNote, setFbNote] = useState('')
  const [inqStatus, setInqStatus] = useState('')
  const [inqReply, setInqReply] = useState('')
  const [inqInternal, setInqInternal] = useState('')
  const [revStatus, setRevStatus] = useState('')
  const [revNote, setRevNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveErr, setSaveErr] = useState<string | null>(null)

  const [searchDraft, setSearchDraft] = useState('')
  const [searchQ, setSearchQ] = useState('')
  const [sortOldest, setSortOldest] = useState(false)
  const [countsByStatus, setCountsByStatus] = useState<Record<string, number>>({})

  useEffect(() => {
    const t = window.setTimeout(() => setSearchQ(searchDraft.trim()), 350)
    return () => window.clearTimeout(t)
  }, [searchDraft])

  useEffect(() => {
    setPage(1)
    setStatusF('all')
    setDetailId(null)
    setSearchDraft('')
    setSearchQ('')
    setSortOldest(false)
    setCountsByStatus({})
  }, [tab])

  useEffect(() => {
    setPage(1)
  }, [searchQ, sortOldest, statusF])

  const listPath =
    tab === 'feedback' ? 'feedback' : tab === 'inquiries' ? 'inquiries' : 'reviews'

  const loadList = useCallback(async () => {
    setError(null)
    setLoading(true)
    const qs = new URLSearchParams()
    qs.set('page', String(page))
    qs.set('limit', String(limit))
    if (statusF !== 'all') qs.set('status', statusF)
    if (searchQ) qs.set('q', searchQ)
    if (sortOldest) qs.set('sort', 'oldest')
    try {
      const res = await fetch(apiUrl(`/api/admin/engagement/${listPath}?${qs}`), {
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as
        | {
            items?: FeedbackRow[] | InquiryRow[] | ReviewRow[]
            total?: number
            message?: string
            countsByStatus?: Record<string, number>
          }
        | null
      if (!res.ok) {
        setTotal(0)
        setFeedbackItems([])
        setInquiryItems([])
        setReviewItems([])
        setCountsByStatus({})
        setError(data?.message || 'Could not load list.')
        return
      }
      const items = Array.isArray(data?.items) ? data.items : []
      const t = typeof data?.total === 'number' ? data.total : 0
      setTotal(t)
      setCountsByStatus(
        data?.countsByStatus && typeof data.countsByStatus === 'object' ? data.countsByStatus : {},
      )
      if (tab === 'feedback') {
        setFeedbackItems(
          (items as FeedbackRow[]).map((r) => ({
            ...r,
            subject: r.subject ?? '',
          })),
        )
      } else if (tab === 'inquiries') {
        setInquiryItems(
          (items as InquiryRow[]).map((r) => ({ ...r, category: r.category ?? 'other' })),
        )
      }
      else setReviewItems(items as ReviewRow[])
    } finally {
      setLoading(false)
    }
  }, [tab, page, statusF, listPath, searchQ, sortOldest])

  useEffect(() => {
    void loadList()
  }, [loadList])

  useEffect(() => {
    if (!detailId) {
      setFbDetail(null)
      setInqDetail(null)
      setRevDetail(null)
      setDetailError(null)
      setSaveErr(null)
      return
    }
    let cancelled = false
    setDetailLoading(true)
    setDetailError(null)
    setSaveErr(null)
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/api/admin/engagement/${listPath}/${detailId}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as
          | { item?: FeedbackRow | InquiryRow | ReviewRow; message?: string }
          | null
        if (cancelled) return
        if (!res.ok) {
          setDetailError(data?.message || 'Could not load item.')
          return
        }
        const item = data?.item
        if (!item) {
          setDetailError('Not found.')
          return
        }
        if (tab === 'feedback') {
          const f = item as FeedbackRow
          setFbDetail(f)
          setFbStatus(f.status === 'archived' || f.status === 'read' ? 'read' : 'submitted')
          setFbNote(f.adminNote ?? '')
        } else if (tab === 'inquiries') {
          const i = item as InquiryRow
          setInqDetail({ ...i, category: i.category ?? 'other' })
          setInqStatus(i.status)
          setInqReply(i.adminReply ?? '')
          setInqInternal(i.internalNote ?? '')
        } else {
          const r = item as ReviewRow
          setRevDetail(r)
          setRevStatus(r.status)
          setRevNote(r.adminNote ?? '')
        }
      } catch {
        if (!cancelled) setDetailError('Could not load item.')
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [detailId, listPath, tab])

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const from = total === 0 ? 0 : (page - 1) * limit + 1
  const to = Math.min(page * limit, total)

  function statusOptionsForTab(): readonly string[] {
    if (tab === 'feedback') return FEEDBACK_STATUSES
    if (tab === 'inquiries') return INQUIRY_STATUSES
    return REVIEW_STATUSES
  }

  const statusKeysForStats =
    tab === 'feedback' ? FEEDBACK_STATUSES : tab === 'inquiries' ? INQUIRY_STATUSES : REVIEW_STATUSES
  const grandTotal = statusKeysForStats.reduce((acc, s) => acc + (countsByStatus[s] ?? 0), 0)

  const statToneCycle = [
    'admin-consultations__stat--blue',
    'admin-consultations__stat--amber',
    'admin-consultations__stat--green',
    'admin-consultations__stat--purple',
  ] as const

  async function submitDetail(e: FormEvent) {
    e.preventDefault()
    if (!detailId) return
    setSaving(true)
    setSaveErr(null)
    try {
      let body: Record<string, string> = {}
      if (tab === 'feedback') {
        body = { status: fbStatus, adminNote: fbNote }
      } else if (tab === 'inquiries') {
        body = { status: inqStatus, adminReply: inqReply, internalNote: inqInternal }
      } else {
        body = { status: revStatus, adminNote: revNote }
      }
      const res = await fetch(apiUrl(`/api/admin/engagement/${listPath}/${detailId}`), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      })
      const data = (await res.json().catch(() => null)) as
        | { item?: FeedbackRow | InquiryRow | ReviewRow; message?: string }
        | null
      if (!res.ok) {
        setSaveErr(data?.message || 'Update failed.')
        return
      }
      const item = data?.item
      if (tab === 'feedback' && item) {
        const f = item as FeedbackRow
        setFbDetail(f)
        setFeedbackItems((prev) => prev.map((x) => (x.id === f.id ? { ...x, ...f } : x)))
      } else if (tab === 'inquiries' && item) {
        const i = { ...(item as InquiryRow), category: (item as InquiryRow).category ?? 'other' }
        setInqDetail(i)
        setInquiryItems((prev) => prev.map((x) => (x.id === i.id ? { ...x, ...i } : x)))
      } else if (item) {
        const r = item as ReviewRow
        setRevDetail(r)
        setReviewItems((prev) => prev.map((x) => (x.id === r.id ? { ...x, ...r } : x)))
      }
      setDetailId(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="admin-engagement admin-consultations">
      <div
        className="admin-machinery__tabs admin-consultations__tabs"
        role="tablist"
        aria-label="Customer feedback, Inquiries & Reviews"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'feedback'}
          className={`admin-machinery__tab${tab === 'feedback' ? ' admin-machinery__tab--active' : ''}`}
          onClick={() => setTab('feedback')}
        >
          Customer feedback
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'inquiries'}
          className={`admin-machinery__tab${tab === 'inquiries' ? ' admin-machinery__tab--active' : ''}`}
          onClick={() => setTab('inquiries')}
        >
          Inquiries
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'reviews'}
          className={`admin-machinery__tab${tab === 'reviews' ? ' admin-machinery__tab--active' : ''}`}
          onClick={() => setTab('reviews')}
        >
          Reviews
        </button>
      </div>

      <div className="admin-consultations__stats" aria-label="Counts by status">
        <div className="admin-consultations__stat admin-consultations__stat--green">
          <span className="admin-consultations__statLabel">Total</span>
          <span className="admin-consultations__statValue">{grandTotal}</span>
        </div>
        {tab !== 'reviews'
          ? statusKeysForStats.map((s, i) => (
              <div key={s} className={`admin-consultations__stat ${statToneCycle[i % statToneCycle.length]}`}>
                <span className="admin-consultations__statLabel">{s.replace(/_/g, ' ')}</span>
                <span className="admin-consultations__statValue">{countsByStatus[s] ?? 0}</span>
              </div>
            ))
          : null}
      </div>

      <div className="admin-consultations__filters">
        <label className="admin-consultations__filter admin-consultations__filter--grow">
          <span>Search</span>
          <input
            type="search"
            placeholder="Subject, message, or title…"
            value={searchDraft}
            onChange={(e) => setSearchDraft(e.target.value)}
            aria-label="Search submissions"
          />
        </label>
        <label className="admin-consultations__filter">
          <span>Sort</span>
          <select
            value={sortOldest ? 'oldest' : 'newest'}
            onChange={(e) => setSortOldest(e.target.value === 'oldest')}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
        </label>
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
            {statusOptionsForTab().map((s) => (
              <option key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <p className="admin-users__banner admin-users__banner--error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="admin-users__muted">Loading…</p>
      ) : tab === 'feedback' ? (
        <div className="admin-users__tableWrap admin-consultations__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Topic</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Message</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {feedbackItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-users__muted">
                    No feedback yet.
                  </td>
                </tr>
              ) : (
                feedbackItems.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.createdAt)}</td>
                    <td>
                      {r.userName || '—'}
                      <div className="admin-consultations__sub">{r.userEmail}</div>
                    </td>
                    <td className="admin-consultations__clamp">{feedbackTopicLabel(r.topic)}</td>
                    <td className="admin-consultations__clamp">{r.subject || '—'}</td>
                    <td>
                      <span className={engagementPillClass('feedback', r.status)}>
                        {feedbackStatusLabel(r.status)}
                      </span>
                    </td>
                    <td className="admin-consultations__clamp">{clip(r.message, 100)}</td>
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
        </div>
      ) : tab === 'inquiries' ? (
        <div className="admin-users__tableWrap admin-consultations__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Topic</th>
                <th>Subject</th>
                <th>Status</th>
                <th>Message</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {inquiryItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="admin-users__muted">
                    No inquiries yet.
                  </td>
                </tr>
              ) : (
                inquiryItems.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.createdAt)}</td>
                    <td>
                      {r.userName || '—'}
                      <div className="admin-consultations__sub">{r.userEmail}</div>
                    </td>
                    <td className="admin-consultations__clamp">
                      {inquiryCategoryLabel(r.category ?? 'other')}
                    </td>
                    <td className="admin-consultations__clamp">{r.subject}</td>
                    <td>
                      <span className={engagementPillClass('inquiries', r.status)}>
                        {r.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="admin-consultations__clamp">{clip(r.message, 80)}</td>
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
        </div>
      ) : (
        <div className="admin-users__tableWrap admin-consultations__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Rating</th>
                <th>Title</th>
                <th>Message</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {reviewItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="admin-users__muted">
                    No reviews yet.
                  </td>
                </tr>
              ) : (
                reviewItems.map((r) => (
                  <tr key={r.id}>
                    <td>{formatDate(r.createdAt)}</td>
                    <td>
                      {r.userName || '—'}
                      <div className="admin-consultations__sub">{r.userEmail}</div>
                    </td>
                    <td title={String(r.rating)}>
                      <span style={{ color: '#d4af37' }}>{stars(r.rating)}</span>
                    </td>
                    <td className="admin-consultations__clamp">{r.title || '—'}</td>
                    <td className="admin-consultations__clamp">{clip(r.message || '—', 100)}</td>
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
        </div>
      )}

      <div className="admin-consultations__pager">
        <span>
          Showing {from}-{to} of {total}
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

      {detailId ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-engagement-detail-title"
          onClick={() => setDetailId(null)}
        >
          <div
            className="admin-consultations__modal admin-consultations__modal--wide"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="admin-engagement-detail-title" className="admin-engagement__modalTitle">
              {tab === 'feedback' ? 'View feedback' : tab === 'inquiries' ? 'View inquiry' : 'View review'}
            </h3>
            {detailLoading ? (
              <p className="admin-users__muted">Loading…</p>
            ) : detailError ? (
              <div className="admin-users__banner admin-users__banner--error">{detailError}</div>
            ) : tab === 'feedback' && fbDetail ? (
              <form className="admin-engagement__detailForm" onSubmit={submitDetail}>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Case details</h4>
                  <dl className="admin-engagement__metaGrid">
                    <dt>Reference</dt>
                    <dd className="admin-consultations__mono">{fbDetail.id.slice(-8)}</dd>
                    <dt>Submitted</dt>
                    <dd>{formatDate(fbDetail.createdAt)}</dd>
                    <dt>Status</dt>
                    <dd>
                      <span className={engagementPillClass('feedback', fbDetail.status)}>
                        {feedbackStatusLabel(fbDetail.status)}
                      </span>
                    </dd>
                    <dt>Topic</dt>
                    <dd>{feedbackTopicLabel(fbDetail.topic)}</dd>
                    <dt>Subject</dt>
                    <dd>{fbDetail.subject || '—'}</dd>
                    <dt>Customer</dt>
                    <dd>
                      {fbDetail.userName || '—'}
                      <div className="admin-consultations__sub">{fbDetail.userEmail}</div>
                    </dd>
                  </dl>
                </section>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Customer message</h4>
                  <div className="admin-engagement__messageBlock">{fbDetail.message}</div>
                </section>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Admin actions</h4>
                  <label className="field">
                    <span className="field__label">Internal note (admin only)</span>
                    <textarea
                      className="field__input"
                      rows={3}
                      value={fbNote}
                      onChange={(e) => setFbNote(e.target.value)}
                      placeholder="Add an internal note for admins only (note to self)."
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">Update status</span>
                    <select
                      className="field__input"
                      value={fbStatus}
                      onChange={(e) => setFbStatus(e.target.value)}
                    >
                      <option value="submitted">Submitted</option>
                      <option value="read">Reviewed</option>
                    </select>
                  </label>
                </section>
                {saveErr ? (
                  <p className="admin-users__banner admin-users__banner--error">{saveErr}</p>
                ) : null}
                <div className="modal__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setDetailId(null)}>
                    Back
                  </button>
                  <button type="submit" className="modal__btnPrimary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : tab === 'inquiries' && inqDetail ? (
              <form className="admin-engagement__detailForm" onSubmit={submitDetail}>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Case details</h4>
                  <dl className="admin-engagement__metaGrid">
                    <dt>Reference</dt>
                    <dd className="admin-consultations__mono">{inqDetail.id.slice(-8)}</dd>
                    <dt>Submitted</dt>
                    <dd>{formatDate(inqDetail.createdAt)}</dd>
                    <dt>Status</dt>
                    <dd>
                      <span className={engagementPillClass('inquiries', inqDetail.status)}>
                        {inqDetail.status.replace(/_/g, ' ')}
                      </span>
                    </dd>
                    <dt>Topic</dt>
                    <dd>{inquiryCategoryLabel(inqDetail.category ?? 'other')}</dd>
                    <dt>Subject</dt>
                    <dd>{inqDetail.subject}</dd>
                    <dt>Customer</dt>
                    <dd>
                      {inqDetail.userName || '—'}
                      <div className="admin-consultations__sub">{inqDetail.userEmail}</div>
                    </dd>
                  </dl>
                </section>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Customer message</h4>
                  <div className="admin-engagement__messageBlock">{inqDetail.message}</div>
                </section>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Admin actions</h4>
                  <label className="field">
                    <span className="field__label">Reply to user</span>
                    <textarea
                      className="field__input"
                      rows={4}
                      value={inqReply}
                      onChange={(e) => setInqReply(e.target.value)}
                      placeholder="Shown on the customer’s My account → Inquiries page. Saving a reply sets status to Resolved."
                    />
                  </label>
                  <label className="field">
                    <span className="field__label">Status (when reply is empty)</span>
                    <select
                      className="field__input"
                      value={inqStatus}
                      onChange={(e) => setInqStatus(e.target.value)}
                    >
                      {INQUIRY_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span className="field__label">Internal note (admin only)</span>
                    <textarea
                      className="field__input"
                      rows={3}
                      value={inqInternal}
                      onChange={(e) => setInqInternal(e.target.value)}
                    />
                  </label>
                </section>
                {saveErr ? (
                  <p className="admin-users__banner admin-users__banner--error">{saveErr}</p>
                ) : null}
                <div className="modal__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setDetailId(null)}>
                    Back
                  </button>
                  <button type="submit" className="modal__btnPrimary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : tab === 'reviews' && revDetail ? (
              <form className="admin-engagement__detailForm" onSubmit={submitDetail}>
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Case details</h4>
                  <dl className="admin-engagement__metaGrid">
                    <dt>Reference</dt>
                    <dd className="admin-consultations__mono">{revDetail.id.slice(-8)}</dd>
                    <dt>Submitted</dt>
                    <dd>{formatDate(revDetail.createdAt)}</dd>
                    <dt>Rating</dt>
                    <dd>
                      <span style={{ color: '#d4af37' }}>{stars(revDetail.rating)}</span>{' '}
                      ({revDetail.rating}/5)
                    </dd>
                    <dt>Title</dt>
                    <dd>{revDetail.title || '—'}</dd>
                    <dt>Message</dt>
                    <dd>{revDetail.message || '—'}</dd>
                    <dt>Customer</dt>
                    <dd>
                      {revDetail.userName || '—'}
                      <div className="admin-consultations__sub">{revDetail.userEmail}</div>
                    </dd>
                  </dl>
                </section>
                {revDetail.message ? (
                  <section className="admin-engagement__section">
                    <h4 className="admin-engagement__sectionTitle">Review text</h4>
                    <div className="admin-engagement__messageBlock">{revDetail.message}</div>
                  </section>
                ) : null}
                <section className="admin-engagement__section">
                  <h4 className="admin-engagement__sectionTitle">Admin actions</h4>
                  <label className="field">
                    <span className="field__label">Admin note</span>
                    <textarea
                      className="field__input"
                      rows={3}
                      value={revNote}
                      onChange={(e) => setRevNote(e.target.value)}
                    />
                  </label>
                </section>
                {saveErr ? (
                  <p className="admin-users__banner admin-users__banner--error">{saveErr}</p>
                ) : null}
                <div className="modal__actions">
                  <button type="button" className="btn btn--ghost" onClick={() => setDetailId(null)}>
                    Back
                  </button>
                  <button type="submit" className="modal__btnPrimary" disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
