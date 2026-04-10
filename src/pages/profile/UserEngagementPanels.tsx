import { useCallback, useEffect, useState } from 'react'

import { apiUrl } from '../../apiBase'

/** Ordered for dropdown — matches backend `UserFeedback.topic` enum. */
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

function inquiryCategoryLabel(value: string) {
  return INQUIRY_CATEGORY_OPTIONS.find((o) => o.value === value)?.label ?? value.replace(/_/g, ' ')
}

export type EngagementContact = { name: string; email: string }

function formatWhen(iso?: string) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  } catch {
    return iso
  }
}

function clip(s: string, n: number) {
  const t = s.trim()
  return t.length <= n ? t : `${t.slice(0, n)}…`
}

function topicLabel(value: string) {
  return FEEDBACK_TOPIC_LABELS[value] ?? value.replace(/_/g, ' ')
}

function feedbackStatusLabel(status: string) {
  if (status === 'read' || status === 'archived') return 'Reviewed'
  return 'Submitted'
}

function EngagementContactBlock({
  contact,
  className,
}: {
  contact: EngagementContact
  className?: string
}) {
  return (
    <div className={className ? `user-engagement-card__contact ${className}` : 'user-engagement-card__contact'}>
      <p className="user-engagement-card__contactTitle">Your contact (for replies)</p>
      <p className="user-engagement-card__contactLine">
        <span className="user-engagement-card__contactKey">Your name</span>
        <span>{contact.name.trim() || '—'}</span>
      </p>
      <p className="user-engagement-card__contactLine">
        <span className="user-engagement-card__contactKey">Email (for reply)</span>
        <span>{contact.email.trim() || '—'}</span>
      </p>
      <p className="user-engagement-card__contactHint">
        Update these anytime in <strong>Account</strong> settings.
      </p>
    </div>
  )
}

function StarRatingInput({
  value,
  onChange,
  groupLabelId,
}: {
  value: number
  onChange: (n: number) => void
  groupLabelId: string
}) {
  const [hover, setHover] = useState<number | null>(null)
  const display = hover ?? value

  return (
    <div
      className="user-engagement__starRow"
      role="group"
      aria-labelledby={groupLabelId}
      onMouseLeave={() => setHover(null)}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={`user-engagement__starBtn${n <= display ? ' user-engagement__starBtn--on' : ''}`}
          aria-label={`Set rating to ${n} out of 5`}
          onMouseEnter={() => setHover(n)}
          onFocus={() => setHover(n)}
          onBlur={() => setHover(null)}
          onClick={() => onChange(n)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onChange(n)
            }
          }}
        >
          ★
        </button>
      ))}
    </div>
  )
}

function StarsReadOnly({ n }: { n: number }) {
  const r = Math.min(5, Math.max(0, Math.floor(Number(n))))
  return (
    <span className="user-engagement__stars" aria-hidden>
      {'★'.repeat(r)}
      {'☆'.repeat(5 - r)}
    </span>
  )
}

// —— Feedback ——
export type FeedbackRow = {
  id: string
  topic: string
  subject: string
  message: string
  status: string
  adminNote: string
  createdAt?: string
  updatedAt?: string
}

export function UserFeedbackPanel({ contact }: { contact: EngagementContact }) {
  const [items, setItems] = useState<FeedbackRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<FeedbackRow | null>(null)
  const [topic, setTopic] = useState('general')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const MAX_FEEDBACK_MESSAGE_WORDS = 250
  const [saving, setSaving] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  function countWords(text: string) {
    const t = text.trim()
    if (!t) return 0
    return t.split(/\s+/).filter(Boolean).length
  }

  function trimToMaxWords(text: string, maxWords: number) {
    const t = text.trim()
    if (!t) return ''
    const words = t.split(/\s+/).filter(Boolean)
    if (words.length <= maxWords) return text
    return words.slice(0, maxWords).join(' ')
  }

  function resetForm() {
    setEditing(null)
    setTopic('general')
    setSubject('')
    setMessage('')
    setFormErr(null)
  }

  const load = useCallback(async () => {
    setErr(null)
    try {
      const res = await fetch(apiUrl('/api/services/feedback'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { items?: FeedbackRow[]; message?: string }
        | null
      if (!res.ok) {
        setItems([])
        setErr(data?.message || 'Could not load feedback.')
        return
      }
      const raw = Array.isArray(data?.items) ? data.items : []
      setItems(
        raw.map((r) => ({
          ...r,
          subject: r.subject ?? '',
        })),
      )
    } catch {
      setItems([])
      setErr('Could not load feedback.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openEdit(row: FeedbackRow) {
    if (row.status !== 'submitted') return
    setEditing(row)
    setTopic(row.topic)
    setSubject(row.subject ?? '')
    setMessage(row.message)
    setFormErr(null)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    setFormErr(null)
    const subj = subject.trim()
    const m = message.trim()
    if (!subj) {
      setFormErr('Please add a short subject.')
      return
    }
    if (!m) {
      setFormErr('Message is required.')
      return
    }
    if (countWords(m) > MAX_FEEDBACK_MESSAGE_WORDS) {
      setFormErr(`Message must be ${MAX_FEEDBACK_MESSAGE_WORDS} words or less.`)
      return
    }
    setSaving(true)
    try {
      const url = editing
        ? apiUrl(`/api/services/feedback/${editing.id}`)
        : apiUrl('/api/services/feedback')
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ topic, subject: subj, message: m }),
      })
      const data = (await res.json().catch(() => null)) as { feedback?: FeedbackRow; message?: string } | null
      if (!res.ok) {
        setFormErr(data?.message || 'Save failed.')
        return
      }
      resetForm()
      await load()
    } catch {
      setFormErr('Save failed.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteRow(row: FeedbackRow) {
    if (!window.confirm('Delete this feedback permanently? This cannot be undone.')) return
    setErr(null)
    setDeletingId(row.id)
    try {
      const res = await fetch(apiUrl(`/api/services/feedback/${row.id}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        setErr(data?.message || 'Could not delete feedback.')
        return
      }
      if (editing?.id === row.id) resetForm()
      await load()
    } catch {
      setErr('Could not delete feedback.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="user-engagement">
      <div className="user-engagement__inlineCard">
        <div className="user-engagement-card user-engagement-card--inline">
          <header className="user-engagement-card__head">
            <h2 id="fb-form-title" className="user-engagement-card__title">
              {editing ? 'Edit feedback' : 'Feedback & complaints'}
            </h2>
            <p className="user-engagement-card__sub">
              {editing
                ? 'Update your message while it is still under review.'
                : 'Send your feedback or complaint to GoviSmart. Our team will review and respond if needed.'}
            </p>
            <hr className="user-engagement-card__rule" />
          </header>
          <form
            className="user-engagement-card__form user-engagement-card__form--splitFb"
            onSubmit={submitForm}
            aria-labelledby="fb-form-title"
          >
            {formErr ? (
              <p className="auth__formError user-engagement-card__gridFull" role="alert">
                {formErr}
              </p>
            ) : null}
            <div className="field">
              <label className="field__label" htmlFor="fb-topic">
                Type
              </label>
              <select
                id="fb-topic"
                className="field__input"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
              >
                  {FEEDBACK_TOPIC_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="fb-subject">
                Subject
              </label>
              <input
                id="fb-subject"
                className="field__input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={200}
                autoComplete="off"
              />
            </div>
            <div className="field user-engagement-card__gridFull">
              <label className="field__label" htmlFor="fb-message">
                Message
              </label>
              <textarea
                id="fb-message"
                className="field__input"
                rows={6}
                value={message}
                onChange={(e) => setMessage(trimToMaxWords(e.target.value, MAX_FEEDBACK_MESSAGE_WORDS))}
                placeholder="Write your message (max 250 words)."
              />
            </div>
            <EngagementContactBlock contact={contact} className="user-engagement-card__gridFull" />
            <div className="user-engagement-card__actions user-engagement-card__gridFull">
              <div className="user-engagement-card__actionsStart">
                {editing ? (
                  <button type="button" className="btn btn--ghost" onClick={resetForm}>
                    Cancel editing
                  </button>
                ) : null}
              </div>
              <button type="submit" className="user-engagement-card__submitFull" disabled={saving}>
                {saving ? 'Sending…' : editing ? 'Save changes' : 'Submit'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <p className="user-dash__formSectionTitle user-engagement__listHeading">Your submissions</p>
      {err ? <p className="admin-users__banner admin-users__banner--error">{err}</p> : null}
      {loading ? (
        <p className="user-dash__muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="user-dash__muted">No feedback yet.</p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Type</th>
                <th scope="col">Subject</th>
                <th scope="col">Status</th>
                <th scope="col">Message</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>{formatWhen(r.createdAt)}</td>
                  <td>{topicLabel(r.topic)}</td>
                  <td>{clip(r.subject || '—', 40)}</td>
                  <td>
                    <span className="user-engagement__status">{feedbackStatusLabel(r.status)}</span>
                  </td>
                  <td>{clip(r.message, 60)}</td>
                  <td>
                    <div className="user-engagement__rowActions">
                      {r.status === 'submitted' ? (
                        <button type="button" className="admin-users__edit" onClick={() => openEdit(r)}>
                          Edit
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="admin-users__delete"
                        disabled={deletingId === r.id}
                        onClick={() => void deleteRow(r)}
                      >
                        {deletingId === r.id ? '…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// —— Inquiries ——
export type InquiryRow = {
  id: string
  category: string
  subject: string
  message: string
  status: string
  adminReply: string
  createdAt?: string
  updatedAt?: string
}

export function UserInquiryPanel({ contact }: { contact: EngagementContact }) {
  const [items, setItems] = useState<InquiryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<InquiryRow | null>(null)
  const [category, setCategory] = useState<string>('other')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const MAX_INQUIRY_MESSAGE_WORDS = 250
  const [saving, setSaving] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  function countWords(text: string) {
    const t = text.trim()
    if (!t) return 0
    return t.split(/\s+/).filter(Boolean).length
  }

  function trimToMaxWords(text: string, maxWords: number) {
    const t = text.trim()
    if (!t) return ''
    const words = t.split(/\s+/).filter(Boolean)
    if (words.length <= maxWords) return text
    return words.slice(0, maxWords).join(' ')
  }

  function resetForm() {
    setEditing(null)
    setCategory('other')
    setSubject('')
    setMessage('')
    setFormErr(null)
  }

  const load = useCallback(async () => {
    setErr(null)
    try {
      const res = await fetch(apiUrl('/api/services/inquiries'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { items?: InquiryRow[]; message?: string }
        | null
      if (!res.ok) {
        setItems([])
        setErr(data?.message || 'Could not load inquiries.')
        return
      }
      const raw = Array.isArray(data?.items) ? data.items : []
      setItems(raw.map((r) => ({ ...r, category: r.category ?? 'other' })))
    } catch {
      setItems([])
      setErr('Could not load inquiries.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openEdit(row: InquiryRow) {
    if (row.status !== 'open') return
    setEditing(row)
    setCategory(row.category ?? 'other')
    setSubject(row.subject)
    setMessage(trimToMaxWords(row.message, MAX_INQUIRY_MESSAGE_WORDS))
    setFormErr(null)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    setFormErr(null)
    const s = subject.trim()
    const m = message.trim()
    if (!s || !m) {
      setFormErr('Subject and message are required.')
      return
    }
    if (countWords(m) > MAX_INQUIRY_MESSAGE_WORDS) {
      setFormErr(`Message must be ${MAX_INQUIRY_MESSAGE_WORDS} words or less.`)
      return
    }
    setSaving(true)
    try {
      const url = editing
        ? apiUrl(`/api/services/inquiries/${editing.id}`)
        : apiUrl('/api/services/inquiries')
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ category, subject: s, message: m }),
      })
      const data = (await res.json().catch(() => null)) as { inquiry?: InquiryRow; message?: string } | null
      if (!res.ok) {
        setFormErr(data?.message || 'Save failed.')
        return
      }
      resetForm()
      await load()
    } catch {
      setFormErr('Save failed.')
    } finally {
      setSaving(false)
    }
  }

  async function deleteRow(row: InquiryRow) {
    if (!window.confirm('Delete this inquiry permanently? This cannot be undone.')) return
    setErr(null)
    setDeletingId(row.id)
    try {
      const res = await fetch(apiUrl(`/api/services/inquiries/${row.id}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        setErr(data?.message || 'Could not delete inquiry.')
        return
      }
      if (editing?.id === row.id) resetForm()
      await load()
    } catch {
      setErr('Could not delete inquiry.')
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="user-engagement">
      <div className="user-engagement__inlineCard">
        <div className="user-engagement-card user-engagement-card--inline">
          <header className="user-engagement-card__head">
            <h2 id="inq-form-title" className="user-engagement-card__title">
              {editing ? 'Edit inquiry' : 'Inquiry'}
            </h2>
            <p className="user-engagement-card__sub">
              {editing
                ? 'Update your inquiry while it is still open.'
                : 'Describe your question clearly. We will get back to you using the contact details below.'}
            </p>
            <hr className="user-engagement-card__rule" />
          </header>
          <form
            className="user-engagement-card__form user-engagement-card__form--splitInq"
            onSubmit={submitForm}
            aria-labelledby="inq-form-title"
          >
            {formErr ? (
              <p className="auth__formError user-engagement-card__gridFull" role="alert">
                {formErr}
              </p>
            ) : null}
            <div className="field">
              <label className="field__label" htmlFor="inq-category">
                Topic
              </label>
              <select
                id="inq-category"
                className="field__input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {INQUIRY_CATEGORY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="inq-subject">
                Subject
              </label>
              <input
                id="inq-subject"
                className="field__input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                maxLength={200}
              />
            </div>
            <div className="field user-engagement-card__gridFull">
              <label className="field__label" htmlFor="inq-message">
                Message
              </label>
              <textarea
                id="inq-message"
                className="field__input"
                rows={6}
                value={message}
                onChange={(e) =>
                  setMessage(trimToMaxWords(e.target.value, MAX_INQUIRY_MESSAGE_WORDS))
                }
                placeholder="Write your message (max 250 words)."
              />
            </div>
            <EngagementContactBlock contact={contact} className="user-engagement-card__gridFull" />
            {editing && editing.adminReply ? (
              <p className="user-dash__muted user-engagement__adminNote user-engagement-card__gridFull">
                <strong>Reply from team:</strong> {editing.adminReply}
              </p>
            ) : null}
            <div className="user-engagement-card__actions user-engagement-card__gridFull">
              <div className="user-engagement-card__actionsStart">
                {editing ? (
                  <button type="button" className="btn btn--ghost" onClick={resetForm}>
                    Cancel editing
                  </button>
                ) : null}
              </div>
              <button type="submit" className="user-engagement-card__submitFull" disabled={saving}>
                {saving ? 'Sending…' : editing ? 'Save changes' : 'Submit'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <p className="user-dash__formSectionTitle user-engagement__listHeading">Your inquiries</p>
      {err ? <p className="admin-users__banner admin-users__banner--error">{err}</p> : null}
      {loading ? (
        <p className="user-dash__muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="user-dash__muted">No inquiries yet.</p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Topic</th>
                <th scope="col">Subject</th>
                      <th scope="col">Message</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>{formatWhen(r.createdAt)}</td>
                  <td>{inquiryCategoryLabel(r.category)}</td>
                  <td>{clip(r.subject, 50)}</td>
                        <td>{clip(r.message, 80)}</td>
                  <td>
                    <span className="user-engagement__status">{r.status.replace(/_/g, ' ')}</span>
                  </td>
                  <td>
                    <div className="user-engagement__rowActions">
                      {r.status === 'open' ? (
                        <button type="button" className="admin-users__edit" onClick={() => openEdit(r)}>
                          Edit
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="admin-users__delete"
                        disabled={deletingId === r.id}
                        onClick={() => void deleteRow(r)}
                      >
                        {deletingId === r.id ? '…' : 'Delete'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items.some((r) => r.adminReply) ? (
        <div className="user-engagement__replies">
          <p className="user-dash__formSectionTitle">Replies from our team</p>
          <ul className="user-engagement__replyList">
            {items
              .filter((r) => r.adminReply.trim())
              .map((r) => (
                <li key={r.id} className="user-engagement__replyCard">
                  <div className="user-engagement__replyMeta">
                    {formatWhen(r.updatedAt)} · {r.subject}
                  </div>
                  <div className="user-engagement__replyBody">{r.adminReply}</div>
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

// —— Reviews ——
export type ReviewRow = {
  id: string
  rating: number
  title: string
  message: string
  status: string
  adminNote: string
  createdAt?: string
  updatedAt?: string
}

export function UserReviewPanel({ contact }: { contact: EngagementContact }) {
  const [items, setItems] = useState<ReviewRow[]>([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState<string | null>(null)
  const [editing, setEditing] = useState<ReviewRow | null>(null)
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const MAX_REVIEW_MESSAGE_WORDS = 100
  const [saving, setSaving] = useState(false)
  const [formErr, setFormErr] = useState<string | null>(null)

  function countWords(text: string) {
    const t = text.trim()
    if (!t) return 0
    return t.split(/\s+/).filter(Boolean).length
  }

  function trimToMaxWords(text: string, maxWords: number) {
    const t = text.trim()
    if (!t) return ''
    const words = t.split(/\s+/).filter(Boolean)
    if (words.length <= maxWords) return text
    return words.slice(0, maxWords).join(' ')
  }

  function resetForm() {
    setEditing(null)
    setRating(0)
    setTitle('')
    setMessage('')
    setFormErr(null)
  }

  const load = useCallback(async () => {
    setErr(null)
    try {
      const res = await fetch(apiUrl('/api/services/reviews'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { items?: ReviewRow[]; message?: string }
        | null
      if (!res.ok) {
        setItems([])
        setErr(data?.message || 'Could not load reviews.')
        return
      }
      setItems(Array.isArray(data?.items) ? data.items : [])
    } catch {
      setItems([])
      setErr('Could not load reviews.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openEdit(row: ReviewRow) {
    if (row.status !== 'pending') return
    setEditing(row)
    setRating(row.rating)
    setTitle(row.title)
    setMessage(trimToMaxWords(row.message, MAX_REVIEW_MESSAGE_WORDS))
    setFormErr(null)
  }

  async function submitForm(e: React.FormEvent) {
    e.preventDefault()
    setFormErr(null)
    if (rating < 1) {
      setFormErr('Please select a star rating (1–5).')
      return
    }
    const m = message.trim()
    if (countWords(m) > MAX_REVIEW_MESSAGE_WORDS) {
      setFormErr(`Message must be ${MAX_REVIEW_MESSAGE_WORDS} words or less.`)
      return
    }
    setSaving(true)
    try {
      const url = editing
        ? apiUrl(`/api/services/reviews/${editing.id}`)
        : apiUrl('/api/services/reviews')
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          rating,
          title: title.trim(),
          message: m,
        }),
      })
      const data = (await res.json().catch(() => null)) as { review?: ReviewRow; message?: string } | null
      if (!res.ok) {
        setFormErr(data?.message || 'Save failed.')
        return
      }
      resetForm()
      await load()
    } catch {
      setFormErr('Save failed.')
    } finally {
      setSaving(false)
    }
  }

  const ratingLabelId = 'rev-rating-label'

  return (
    <div className="user-engagement">
      <div className="user-engagement__inlineCard">
        <div className="user-engagement-card user-engagement-card--inline">
          <header className="user-engagement-card__head">
            <h2 id="rev-form-title" className="user-engagement-card__title">
              {editing ? 'Edit review' : 'Rate our website'}
            </h2>
            <p className="user-engagement-card__sub">
              {editing
                ? 'Update your rating or review while it is still pending.'
                : 'Tell us about your experience with our service.'}
            </p>
            <hr className="user-engagement-card__rule" />
          </header>
          <form className="user-engagement-card__form" onSubmit={submitForm} aria-labelledby="rev-form-title">
            {formErr ? (
              <p className="auth__formError user-engagement-card__gridFull" role="alert">
                {formErr}
              </p>
            ) : null}
            <div className="field user-engagement-card__gridFull">
              <span id={ratingLabelId} className="field__label">
                Rating
              </span>
              <StarRatingInput value={rating} onChange={setRating} groupLabelId={ratingLabelId} />
              <p className="user-engagement__starHint">Click to rate (1–5 stars).</p>
            </div>
            <div className="field user-engagement-card__gridFull">
              <label className="field__label" htmlFor="rev-title">
                Title (optional)
              </label>
              <input
                id="rev-title"
                className="field__input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
              />
            </div>
            <div className="field user-engagement-card__gridFull">
              <label className="field__label" htmlFor="rev-message">
                Review
              </label>
              <textarea
                id="rev-message"
                className="field__input"
                rows={6}
                value={message}
                onChange={(e) => setMessage(trimToMaxWords(e.target.value, MAX_REVIEW_MESSAGE_WORDS))}
                placeholder="Share details about your experience (max 100 words)."
              />
            </div>
            <EngagementContactBlock contact={contact} className="user-engagement-card__gridFull" />
            {editing && editing.adminNote ? (
              <p className="user-dash__muted user-engagement__adminNote user-engagement-card__gridFull">
                <strong>Note from team:</strong> {editing.adminNote}
              </p>
            ) : null}
            <div className="user-engagement-card__actions user-engagement-card__actions--review user-engagement-card__gridFull">
              <div className="user-engagement-card__actionsStart">
                {editing ? (
                  <button type="button" className="btn btn--ghost" onClick={resetForm}>
                    Cancel editing
                  </button>
                ) : null}
              </div>
              <button
                type="submit"
                className="user-engagement-card__submitFull"
                disabled={saving || rating < 1}
              >
                {saving ? 'Sending…' : editing ? 'Save changes' : 'Submit review'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <p className="user-dash__formSectionTitle user-engagement__listHeading">Your reviews</p>
      {err ? <p className="admin-users__banner admin-users__banner--error">{err}</p> : null}
      {loading ? (
        <p className="user-dash__muted">Loading…</p>
      ) : items.length === 0 ? (
        <p className="user-dash__muted">No reviews yet.</p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Rating</th>
                <th scope="col">Title</th>
                <th scope="col">Message</th>
                <th scope="col"> </th>
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>{formatWhen(r.createdAt)}</td>
                  <td>
                    <StarsReadOnly n={r.rating} />
                  </td>
                  <td>{r.title || '—'}</td>
                  <td>{clip(r.message, 90)}</td>
                  <td>
                    {r.status === 'pending' ? (
                      <button type="button" className="admin-users__edit" onClick={() => openEdit(r)}>
                        Edit
                      </button>
                    ) : (
                      <span className="user-dash__muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
