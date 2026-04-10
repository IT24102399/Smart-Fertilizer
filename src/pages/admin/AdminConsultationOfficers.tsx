import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'
import { isValidEmail, normalizePhone } from '../../utils/registrationFieldErrors'
import {
  CATEGORY_SHORT,
  CONSULTATION_CATEGORIES,
  CONSULTATION_DISTRICTS,
  type OfficerRow,
  formatSpecializations,
} from './consultationAdminShared'

export default function AdminConsultationOfficers() {
  const [officers, setOfficers] = useState<OfficerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [officerModal, setOfficerModal] = useState<'add' | OfficerRow | null>(null)
  const [officerForm, setOfficerForm] = useState({
    name: '',
    phone: '',
    email: '',
    notes: '',
    maxConcurrentRequests: 5,
    districts: [] as string[],
    serviceTypes: [] as string[],
    specializations: [] as string[],
    active: true,
  })
  const [officerSaving, setOfficerSaving] = useState(false)
  const [officerDeletingId, setOfficerDeletingId] = useState<string | null>(null)
  const [officerFormError, setOfficerFormError] = useState<string | null>(null)
  const [officerTouched, setOfficerTouched] = useState({
    name: false,
    phone: false,
    email: false,
    maxConcurrentRequests: false,
    districts: false,
    serviceTypes: false,
    specializations: false,
  })

  const loadOfficers = useCallback(async () => {
    setError(null)
    const res = await fetch(apiUrl('/api/admin/officers'), { credentials: 'include' })
    const data = (await res.json().catch(() => null)) as { officers?: OfficerRow[]; message?: string } | null
    if (!res.ok) {
      setError(data?.message || 'Could not load officers.')
      setOfficers([])
      return
    }
    setOfficers(data?.officers ?? [])
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      await loadOfficers()
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [loadOfficers])

  function openOfficerAdd() {
    setOfficerFormError(null)
    setOfficerModal('add')
    setOfficerForm({
      name: '',
      phone: '',
      email: '',
      notes: '',
      maxConcurrentRequests: 5,
      districts: ['Colombo'],
      serviceTypes: ['Onsite visit'],
      specializations: ['Soil testing & analysis - onsite'],
      active: true,
    })
    setOfficerTouched({
      name: false,
      phone: false,
      email: false,
      maxConcurrentRequests: false,
      districts: false,
      serviceTypes: false,
      specializations: false,
    })
  }

  function openOfficerEdit(o: OfficerRow) {
    setOfficerFormError(null)
    setOfficerModal(o)
    setOfficerForm({
      name: o.name,
      phone: o.phone,
      email: o.email,
      notes: o.notes ?? '',
      maxConcurrentRequests: o.maxConcurrentRequests,
      districts: [...o.districts],
      serviceTypes: [...o.serviceTypes],
      specializations: [...(o.specializations ?? [])],
      active: o.active,
    })
    setOfficerTouched({
      name: false,
      phone: false,
      email: false,
      maxConcurrentRequests: false,
      districts: false,
      serviceTypes: false,
      specializations: false,
    })
  }

  const officerFieldErrors = {
    name: !officerForm.name.trim()
      ? 'Name is required.'
      : /\d/.test(officerForm.name.trim())
        ? 'Name cannot contain numbers.'
        : '',
    phone: (() => {
      const normalized = normalizePhone(officerForm.phone)
      if (!normalized) return 'Phone number is required.'
      if (normalized.replace(/\D/g, '').length !== 10) return 'Enter a valid 10-digit phone number.'
      return ''
    })(),
    email: !officerForm.email.trim()
      ? 'Email is required.'
      : !isValidEmail(officerForm.email)
        ? 'Enter a valid email address.'
        : '',
    maxConcurrentRequests:
      !Number.isFinite(officerForm.maxConcurrentRequests) ||
      officerForm.maxConcurrentRequests < 1 ||
      officerForm.maxConcurrentRequests > 50
        ? 'Max concurrent requests must be between 1 and 50.'
        : '',
    districts: officerForm.districts.length === 0 ? 'Select at least one district.' : '',
    serviceTypes: officerForm.serviceTypes.length === 0 ? 'Select at least one delivery type.' : '',
    specializations: officerForm.specializations.length === 0 ? 'Select at least one specialization category.' : '',
  }

  async function saveOfficer(e: FormEvent) {
    e.preventDefault()
    setOfficerFormError(null)
    setOfficerTouched({
      name: true,
      phone: true,
      email: true,
      maxConcurrentRequests: true,
      districts: true,
      serviceTypes: true,
      specializations: true,
    })
    const name = officerForm.name.trim()
    const normalizedPhone = normalizePhone(officerForm.phone)
    const hasErrors = Object.values(officerFieldErrors).some(Boolean)
    if (hasErrors) {
      setOfficerFormError('Please fix the highlighted fields.')
      return
    }
    setOfficerSaving(true)
    setError(null)
    try {
      if (officerModal === 'add') {
        const res = await fetch(apiUrl('/api/admin/officers'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...officerForm,
            name,
            phone: normalizedPhone,
            email: officerForm.email.trim().toLowerCase(),
            notes: officerForm.notes.trim(),
          }),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setError(data?.message || 'Could not create officer.')
          return
        }
      } else if (officerModal && typeof officerModal === 'object') {
        const res = await fetch(apiUrl(`/api/admin/officers/${officerModal.id}`), {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...officerForm,
            name,
            phone: normalizedPhone,
            email: officerForm.email.trim().toLowerCase(),
            notes: officerForm.notes.trim(),
          }),
        })
        const data = (await res.json().catch(() => null)) as { message?: string } | null
        if (!res.ok) {
          setError(data?.message || 'Could not update officer.')
          return
        }
      }
      setOfficerModal(null)
      setOfficerFormError(null)
      await loadOfficers()
    } finally {
      setOfficerSaving(false)
    }
  }

  async function deactivateOfficer(id: string) {
    if (!confirm('Deactivate this officer?')) return
    const res = await fetch(apiUrl(`/api/admin/officers/${id}`), {
      method: 'DELETE',
      credentials: 'include',
    })
    if (res.ok) await loadOfficers()
  }

  async function deleteOfficerPermanently(id: string, name: string) {
    if (
      !confirm(
        `Permanently delete "${name}" from the database? This cannot be undone. Officers linked to consultation requests cannot be deleted.`,
      )
    ) {
      return
    }
    setError(null)
    setOfficerDeletingId(id)
    try {
      const res = await fetch(apiUrl(`/api/admin/officers/${id}/permanent`), {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Could not delete officer.')
        return
      }
      await loadOfficers()
    } finally {
      setOfficerDeletingId(null)
    }
  }

  return (
    <>
      {error ? <div className="admin-users__banner admin-users__banner--error">{error}</div> : null}

      {loading ? (
        <p className="admin-users__muted">Loading…</p>
      ) : (
        <>
          <div className="admin-consultations__queueHead">
            <h2 className="admin-consultations__sectionTitle">Agricultural officers</h2>
            <button type="button" className="admin-consultations__addOfficer" onClick={openOfficerAdd}>
              + Add officer
            </button>
          </div>

          <div className="admin-users__tableWrap">
            <table className="admin-users__table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Specialization</th>
                  <th>Districts</th>
                  <th>Contact</th>
                  <th>Open requests</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {officers.map((o) => (
                  <tr key={o.id}>
                    <td>{o.name}</td>
                    <td className="admin-consultations__clamp">
                      {formatSpecializations(o.specializations ?? [])}
                    </td>
                    <td className="admin-consultations__clamp">{o.districts.join(', ')}</td>
                    <td>{o.phone}</td>
                    <td>
                      {o.openRequestCount} / {o.maxConcurrentRequests}
                    </td>
                    <td>
                      <span
                        className={
                          o.availability === 'available'
                            ? 'admin-consultations__avail admin-consultations__avail--ok'
                            : 'admin-consultations__avail admin-consultations__avail--busy'
                        }
                      >
                        {o.availability === 'available' ? 'Available' : 'Busy'}
                      </span>
                      {!o.active ? ' (inactive)' : null}
                    </td>
                    <td>
                      <div className="admin-consultations__rowActions">
                        <button
                          type="button"
                          className="admin-consultations__linkbtn"
                          onClick={() => openOfficerEdit(o)}
                          disabled={officerDeletingId === o.id}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="admin-consultations__linkbtn"
                          onClick={() => void deactivateOfficer(o.id)}
                          disabled={officerDeletingId === o.id}
                        >
                          Deactivate
                        </button>
                        <button
                          type="button"
                          className="admin-consultations__linkbtn admin-consultations__linkbtn--danger"
                          onClick={() => void deleteOfficerPermanently(o.id, o.name)}
                          disabled={officerDeletingId === o.id}
                        >
                          {officerDeletingId === o.id ? 'Deleting…' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="admin-consultations__quick">
            <button type="button" className="admin-consultations__quickBtn" disabled>
              Generate monthly report
            </button>
            <button type="button" className="admin-consultations__quickBtn" disabled>
              Send notifications
            </button>
            <button type="button" className="admin-consultations__quickBtn" disabled>
              View analytics
            </button>
          </div>
        </>
      )}

      {officerModal ? (
        <div
          className="admin-consultations__overlay"
          role="dialog"
          aria-modal
          onClick={() => !officerSaving && setOfficerModal(null)}
        >
          <div
            className="admin-consultations__modal admin-consultations__modal--wide"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>{officerModal === 'add' ? 'Add officer' : 'Edit officer'}</h3>
            {officerFormError ? <div className="admin-users__banner admin-users__banner--error">{officerFormError}</div> : null}
            <form onSubmit={saveOfficer} className="admin-consultations__officerForm">
              <label className="admin-consultations__filter">
                <span>Name</span>
                <input
                  value={officerForm.name}
                  onChange={(e) => setOfficerForm((f) => ({ ...f, name: e.target.value }))}
                  onBlur={() => setOfficerTouched((t) => ({ ...t, name: true }))}
                  aria-invalid={Boolean(officerTouched.name && officerFieldErrors.name)}
                  required
                />
                {officerTouched.name && officerFieldErrors.name ? (
                  <p className="field__error" role="alert">{officerFieldErrors.name}</p>
                ) : null}
              </label>
              <label className="admin-consultations__filter">
                <span>Phone</span>
                <input
                  value={officerForm.phone}
                  onChange={(e) => setOfficerForm((f) => ({ ...f, phone: e.target.value }))}
                  onBlur={() => setOfficerTouched((t) => ({ ...t, phone: true }))}
                  aria-invalid={Boolean(officerTouched.phone && officerFieldErrors.phone)}
                  required
                />
                {officerTouched.phone && officerFieldErrors.phone ? (
                  <p className="field__error" role="alert">{officerFieldErrors.phone}</p>
                ) : null}
              </label>
              <label className="admin-consultations__filter">
                <span>Email</span>
                <input
                  type="email"
                  value={officerForm.email}
                  onChange={(e) => setOfficerForm((f) => ({ ...f, email: e.target.value }))}
                  onBlur={() => setOfficerTouched((t) => ({ ...t, email: true }))}
                  aria-invalid={Boolean(officerTouched.email && officerFieldErrors.email)}
                  required
                />
                {officerTouched.email && officerFieldErrors.email ? (
                  <p className="field__error" role="alert">{officerFieldErrors.email}</p>
                ) : null}
              </label>
              <label className="admin-consultations__filter">
                <span>Max concurrent requests</span>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={officerForm.maxConcurrentRequests}
                  onChange={(e) =>
                    setOfficerForm((f) => ({
                      ...f,
                      maxConcurrentRequests: Number(e.target.value) || 1,
                    }))
                  }
                  onBlur={() => setOfficerTouched((t) => ({ ...t, maxConcurrentRequests: true }))}
                />
                {officerTouched.maxConcurrentRequests && officerFieldErrors.maxConcurrentRequests ? (
                  <p className="field__error" role="alert">{officerFieldErrors.maxConcurrentRequests}</p>
                ) : null}
              </label>
              <fieldset className="admin-consultations__fieldset">
                <legend>Districts</legend>
                <div className="admin-consultations__checks">
                  {CONSULTATION_DISTRICTS.map((d) => (
                    <label key={d}>
                      <input
                        type="checkbox"
                        checked={officerForm.districts.includes(d)}
                        onChange={(e) => {
                          setOfficerTouched((t) => ({ ...t, districts: true }))
                          setOfficerForm((f) => ({
                            ...f,
                            districts: e.target.checked
                              ? [...f.districts, d]
                              : f.districts.filter((x) => x !== d),
                          }))
                        }}
                      />{' '}
                      {d}
                    </label>
                  ))}
                </div>
                {officerTouched.districts && officerFieldErrors.districts ? (
                  <p className="field__error" role="alert">{officerFieldErrors.districts}</p>
                ) : null}
              </fieldset>
              <fieldset className="admin-consultations__fieldset">
                <legend>Delivery type</legend>
                <label>
                  <input
                    type="checkbox"
                    checked={officerForm.serviceTypes.includes('Onsite visit')}
                    onChange={(e) => {
                      setOfficerTouched((t) => ({ ...t, serviceTypes: true }))
                      setOfficerForm((f) => ({
                        ...f,
                        serviceTypes: e.target.checked
                          ? [...f.serviceTypes, 'Onsite visit']
                          : f.serviceTypes.filter((x) => x !== 'Onsite visit'),
                      }))
                    }}
                  />{' '}
                  Onsite visit
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={officerForm.serviceTypes.includes('Online service')}
                    onChange={(e) => {
                      setOfficerTouched((t) => ({ ...t, serviceTypes: true }))
                      setOfficerForm((f) => ({
                        ...f,
                        serviceTypes: e.target.checked
                          ? [...f.serviceTypes, 'Online service']
                          : f.serviceTypes.filter((x) => x !== 'Online service'),
                      }))
                    }}
                  />{' '}
                  Online service
                </label>
                {officerTouched.serviceTypes && officerFieldErrors.serviceTypes ? (
                  <p className="field__error" role="alert">{officerFieldErrors.serviceTypes}</p>
                ) : null}
              </fieldset>
              <fieldset className="admin-consultations__fieldset">
                <legend>Specialization (service categories)</legend>
                <div className="admin-consultations__checks">
                  {CONSULTATION_CATEGORIES.map((c) => (
                    <label key={c}>
                      <input
                        type="checkbox"
                        checked={officerForm.specializations.includes(c)}
                        onChange={(e) => {
                          setOfficerTouched((t) => ({ ...t, specializations: true }))
                          setOfficerForm((f) => ({
                            ...f,
                            specializations: e.target.checked
                              ? [...f.specializations, c]
                              : f.specializations.filter((x) => x !== c),
                          }))
                        }}
                      />{' '}
                      {CATEGORY_SHORT[c] ?? c}
                    </label>
                  ))}
                </div>
                {officerTouched.specializations && officerFieldErrors.specializations ? (
                  <p className="field__error" role="alert">{officerFieldErrors.specializations}</p>
                ) : null}
              </fieldset>
              <label className="admin-consultations__filter">
                <span>Notes</span>
                <textarea
                  rows={2}
                  value={officerForm.notes}
                  onChange={(e) => setOfficerForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </label>
              {officerModal !== 'add' ? (
                <label className="admin-consultations__filter">
                  <input
                    type="checkbox"
                    checked={officerForm.active}
                    onChange={(e) => setOfficerForm((f) => ({ ...f, active: e.target.checked }))}
                  />{' '}
                  Active
                </label>
              ) : null}
              <div className="admin-consultations__modalActions">
                <button type="button" onClick={() => setOfficerModal(null)} disabled={officerSaving}>
                  Cancel
                </button>
                <button type="submit" disabled={officerSaving}>
                  {officerSaving ? 'Saving…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  )
}
