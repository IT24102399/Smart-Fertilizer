import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import { isValidEmail, normalizePhone } from '../../utils/registrationFieldErrors'

type ServiceCategory =
  | 'Soil testing & analysis - onsite'
  | 'Fertilizer guidance - online'
  | 'Pest & disease support - onsite'
  | 'Water/irrigation guidance - onsite'
  | 'Field visit & crop inspection - onsite'
  | 'awareness sessions - online'

const categories: ServiceCategory[] = [
  'Soil testing & analysis - onsite',
  'Fertilizer guidance - online',
  'Pest & disease support - onsite',
  'Water/irrigation guidance - onsite',
  'Field visit & crop inspection - onsite',
  'awareness sessions - online',
]

const categoryToServiceType: Record<
  ServiceCategory,
  'Online service' | 'Onsite visit'
> = {
  'Soil testing & analysis - onsite': 'Onsite visit',
  'Fertilizer guidance - online': 'Online service',
  'Pest & disease support - onsite': 'Onsite visit',
  'Water/irrigation guidance - onsite': 'Onsite visit',
  'Field visit & crop inspection - onsite': 'Onsite visit',
  'awareness sessions - online': 'Online service',
}

const districts = [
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

export default function ConsultationPlaceholder() {
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [slotAvailable, setSlotAvailable] = useState<boolean | null>(null)
  const [checkingSlot, setCheckingSlot] = useState(false)
  const [districtOpen, setDistrictOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const districtDropdownRef = useRef<HTMLDivElement | null>(null)
  const categoryDropdownRef = useRef<HTMLDivElement | null>(null)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [touched, setTouched] = useState({
    contactName: false,
    phone: false,
    email: false,
  })

  const todayISO = useMemo(() => {
    const d = new Date()
    // YYYY-MM-DD in local time
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }, [])

  const [values, setValues] = useState<{
    date: string
    timeSlot: string
    district: string
    category: ServiceCategory | ''
    serviceType: '' | 'Online service' | 'Onsite visit'
    contactName: string
    phone: string
    email: string
    address: string
    notes: string
    urgentPestOutbreak: boolean
  }>({
    date: todayISO,
    timeSlot: '',
    district: '',
    category: '' as ServiceCategory | '',
    serviceType: '' as '' | 'Online service' | 'Onsite visit',
    contactName: '',
    phone: '',
    email: '',
    address: '',
    notes: '',
    urgentPestOutbreak: false,
  })

  useEffect(() => {
    if (!values.date || !values.timeSlot || !values.district || !values.category) {
      setSlotAvailable(null)
      return
    }
    const st = categoryToServiceType[values.category as ServiceCategory]
    let cancelled = false
    setCheckingSlot(true)
    const qs = new URLSearchParams({
      date: values.date,
      timeSlot: values.timeSlot,
      district: values.district,
      serviceType: st,
      category: values.category as string,
    })
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/api/services/consultation-requests/availability?${qs}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as { available?: boolean } | null
        if (!cancelled && res.ok && data && typeof data.available === 'boolean') {
          setSlotAvailable(data.available)
        } else if (!cancelled) {
          setSlotAvailable(null)
        }
      } catch {
        if (!cancelled) setSlotAvailable(null)
      } finally {
        if (!cancelled) setCheckingSlot(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [values.date, values.timeSlot, values.district, values.category])

  useEffect(() => {
    if (!districtOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!districtDropdownRef.current) return
      const target = event.target as Node
      if (!districtDropdownRef.current.contains(target)) {
        setDistrictOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [districtOpen])

  useEffect(() => {
    if (!categoryOpen) return
    const onPointerDown = (event: PointerEvent) => {
      if (!categoryDropdownRef.current) return
      const target = event.target as Node
      if (!categoryDropdownRef.current.contains(target)) {
        setCategoryOpen(false)
      }
    }
    window.addEventListener('pointerdown', onPointerDown)
    return () => window.removeEventListener('pointerdown', onPointerDown)
  }, [categoryOpen])

  const contactErrors = useMemo(() => {
    const errors: { contactName: string; phone: string; email: string } = {
      contactName: '',
      phone: '',
      email: '',
    }
    const name = values.contactName.trim()
    if (!name) errors.contactName = 'Name is required.'
    else if (/\d/.test(name)) errors.contactName = 'Name cannot contain numbers.'

    const normalizedPhone = normalizePhone(values.phone)
    if (!normalizedPhone) errors.phone = 'Phone number is required.'
    else if (normalizedPhone.replace(/\D/g, '').length !== 10) {
      errors.phone = 'Enter a valid 10-digit phone number.'
    }

    if (!values.email.trim()) errors.email = 'Email is required.'
    else if (!isValidEmail(values.email)) errors.email = 'Enter a valid email address.'

    return errors
  }, [values.contactName, values.phone, values.email])

  const canSubmit = useMemo(() => {
    if (submitting) return false
    if (!values.date) return false
    if (!values.timeSlot) return false
    if (!values.district) return false
    if (!values.category) return false
    if (!values.serviceType) return false
    if (!values.contactName.trim()) return false
    if (!values.phone.trim()) return false
    if (!values.email.trim()) return false
    if (!values.address.trim()) return false
    if (contactErrors.contactName || contactErrors.phone || contactErrors.email) return false
    if (slotAvailable === false) return false
    return true
  }, [submitting, values, slotAvailable, contactErrors])

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setSubmitAttempted(true)
    setTouched({ contactName: true, phone: true, email: true })
    setError(null)
    setSuccess(null)
    if (!canSubmit) {
      if (contactErrors.contactName || contactErrors.phone || contactErrors.email) {
        setError('Please fix contact detail errors before submitting.')
      }
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(apiUrl('/api/services/consultation-requests'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: values.date,
          timeSlot: values.timeSlot,
          district: values.district,
          category: values.category,
          serviceType: values.category
            ? categoryToServiceType[values.category as ServiceCategory]
            : values.serviceType,
          contactName: values.contactName.trim(),
          phone: normalizePhone(values.phone),
          email: values.email.trim().toLowerCase(),
          address: values.address.trim(),
          notes: values.notes.trim(),
          urgentPestOutbreak: values.urgentPestOutbreak,
        }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        const fallback =
          res.status === 401
            ? 'You need to be logged in to submit a request.'
            : res.status === 409
              ? 'No officer is available for this date and time. Please choose another slot.'
              : res.status === 404
                ? 'API not found (404). Use the Vite URL shown in the terminal (not an old tab on another port). Fully restart the backend (Ctrl+C, then cd backend && npm run dev). Check http://127.0.0.1:5000/api/services/health — if that 404s, the backend process is outdated. Otherwise set VITE_API_BASE_URL or VITE_API_PROXY_TARGET as in .env.example.'
                : res.status === 502 || res.status === 504
                  ? 'Backend is not running or not reachable on port 5000. In another terminal: cd backend && npm run dev'
                  : res.status >= 500
                    ? 'Server error — check MONGODB_URI, JWT_SECRET, and backend logs.'
                    : `Something went wrong (HTTP ${res.status}).`
        setError(typeof data?.message === 'string' && data.message ? data.message : fallback)
        return
      }
      setSuccess('Request submitted successfully. Our team will contact you soon.')
    } catch (err) {
      const network =
        err instanceof TypeError &&
        /failed to fetch|networkerror|load failed/i.test(String(err.message))
      setError(
        network
          ? 'Network error — start the backend (cd backend && npm run dev) and the Vite app (npm run dev). Do not open index.html directly; use http://localhost:5173.'
          : 'Could not submit request. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="services-request services-request--page">
      <div className="services-request__page">
        <header className="services-request__pageHero">
          <h1 className="services-request__pageTitle">Request a Service</h1>
          <p className="services-request__pageLead">
            Book agronomy support for your season — pick a time, your district, and how we can help.
            Our team will follow up after you submit.
          </p>
        </header>

        <div className="services-request__layout">
          <div className="services-request__card">
          <h2 className="services-request__formSectionTitle">Your request details</h2>
          <form onSubmit={onSubmit}>
          <div className="services-request__row services-request__row2">
            <div className="services-request__field">
              <label className="field__label" htmlFor="date">
                Date &amp; Time *
              </label>
              <div className="services-request__datetime">
                <input
                  id="date"
                  className="field__input"
                  type="date"
                  min={todayISO}
                  value={values.date}
                  onChange={(e) => setValues((v) => ({ ...v, date: e.target.value }))}
                  required
                />
                <select
                  className="field__input"
                  value={values.timeSlot}
                  onChange={(e) => setValues((v) => ({ ...v, timeSlot: e.target.value }))}
                  required
                >
                  <option value="">-- Select time --</option>
                  <option value="Morning (9:00 - 11:00)">Morning (9:00 - 11:00)</option>
                  <option value="Midday (11:00 - 1:00)">Midday (11:00 - 1:00)</option>
                  <option value="Afternoon (1:00 - 3:00)">Afternoon (1:00 - 3:00)</option>
                </select>
              </div>
              <div className="services-request__help">
                Select a date below, then choose time slot.
              </div>
            </div>
          </div>

          <div className="services-request__grid">
            <div className="services-request__field">
              <label className="field__label" htmlFor="district">
                Your District *
              </label>
              <div className="services-request__dropdown" ref={districtDropdownRef}>
                <button
                  id="district"
                  type="button"
                  className="field__input services-request__dropdownTrigger"
                  aria-haspopup="listbox"
                  aria-expanded={districtOpen}
                  onClick={() => setDistrictOpen((v) => !v)}
                >
                  {values.district || '-- Choose your district --'}
                </button>
                {districtOpen ? (
                  <div className="services-request__dropdownMenu" role="listbox" aria-label="District">
                    {districts.map((d) => (
                      <button
                        key={d}
                        type="button"
                        role="option"
                        aria-selected={values.district === d}
                        className={`services-request__dropdownItem${values.district === d ? ' services-request__dropdownItem--selected' : ''}`}
                        onClick={() => {
                          setValues((v) => ({ ...v, district: d }))
                          setDistrictOpen(false)
                        }}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="services-request__field">
              <label className="field__label" htmlFor="category">
                Service Category *
              </label>
              <div className="services-request__dropdown" ref={categoryDropdownRef}>
                <button
                  id="category"
                  type="button"
                  className="field__input services-request__dropdownTrigger"
                  aria-haspopup="listbox"
                  aria-expanded={categoryOpen}
                  onClick={() => setCategoryOpen((v) => !v)}
                >
                  {values.category || '-- Select service --'}
                </button>
                {categoryOpen ? (
                  <div className="services-request__dropdownMenu" role="listbox" aria-label="Service category">
                    {categories.map((c) => (
                      <button
                        key={c}
                        type="button"
                        role="option"
                        aria-selected={values.category === c}
                        className={`services-request__dropdownItem${values.category === c ? ' services-request__dropdownItem--selected' : ''}`}
                        onClick={() => {
                          const nextCat = c as ServiceCategory
                          setValues((v) => ({
                            ...v,
                            category: nextCat,
                            serviceType: nextCat ? categoryToServiceType[nextCat] : '',
                          }))
                          setCategoryOpen(false)
                        }}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="services-request__field">
              <div className="services-request__typeLabel">Service Type *</div>
              <div className="services-request__radioRow">
                <label className="services-request__radio">
                  <input
                    type="radio"
                    name="serviceType"
                    value="Online service"
                    checked={values.serviceType === 'Online service'}
                    disabled={values.category === ''}
                    onChange={() =>
                      setValues((v) => ({ ...v, serviceType: 'Online service' }))
                    }
                  />
                  Online service
                </label>
                <label className="services-request__radio">
                  <input
                    type="radio"
                    name="serviceType"
                    value="Onsite visit"
                    checked={values.serviceType === 'Onsite visit'}
                    disabled={values.category === ''}
                    onChange={() =>
                      setValues((v) => ({ ...v, serviceType: 'Onsite visit' }))
                    }
                  />
                  Onsite visit
                </label>
              </div>
            </div>
          </div>

          {values.date && values.timeSlot && values.district && values.category ? (
            checkingSlot ? (
              <p className="services-request__listHint">Checking officer availability for this slot…</p>
            ) : slotAvailable === false ? (
              <div className="services-request__alert services-request__alert--error" role="alert">
                No agricultural officer is available for this date and time in your district. Please
                choose another date or time slot.
              </div>
            ) : slotAvailable === true ? (
              <p className="services-request__listHint services-request__slotOk">
                This slot has officer availability — you can submit.
              </p>
            ) : null
          ) : null}

          <div className="services-request__urgent">
            <label className="services-request__urgentLabel" htmlFor="urgentPestOutbreak">
              <input
                id="urgentPestOutbreak"
                type="checkbox"
                className="services-request__urgentCheckbox"
                checked={values.urgentPestOutbreak}
                onChange={(e) =>
                  setValues((v) => ({ ...v, urgentPestOutbreak: e.target.checked }))
                }
              />
              <span className="services-request__urgentText">
                <span className="services-request__urgentTitle">
                  Mark as urgent (pest outbreak)
                </span>
                <span className="services-request__urgentHint">
                  Urgent requests are prioritized based on availability.
                </span>
              </span>
            </label>
          </div>

          <div className="services-request__divider" />

          <h3 className="services-request__sectionTitle">Contact Details *</h3>

          <div className="services-request__grid services-request__grid3">
            <div className="services-request__field">
              <label className="field__label" htmlFor="contactName">
                Your Name *
              </label>
              <input
                id="contactName"
                className="field__input"
                value={values.contactName}
                onChange={(e) => setValues((v) => ({ ...v, contactName: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, contactName: true }))}
                aria-invalid={Boolean((submitAttempted || touched.contactName) && contactErrors.contactName)}
                required
              />
              {(submitAttempted || touched.contactName) && contactErrors.contactName ? (
                <p className="field__error" role="alert">{contactErrors.contactName}</p>
              ) : null}
            </div>

            <div className="services-request__field">
              <label className="field__label" htmlFor="phone">
                Phone Number *
              </label>
              <input
                id="phone"
                className="field__input"
                value={values.phone}
                onChange={(e) => setValues((v) => ({ ...v, phone: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
                aria-invalid={Boolean((submitAttempted || touched.phone) && contactErrors.phone)}
                required
              />
              {(submitAttempted || touched.phone) && contactErrors.phone ? (
                <p className="field__error" role="alert">{contactErrors.phone}</p>
              ) : null}
            </div>

            <div className="services-request__field">
              <label className="field__label" htmlFor="email">
                Email *
              </label>
              <input
                id="email"
                className="field__input"
                type="email"
                value={values.email}
                onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
                onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                aria-invalid={Boolean((submitAttempted || touched.email) && contactErrors.email)}
                required
              />
              {(submitAttempted || touched.email) && contactErrors.email ? (
                <p className="field__error" role="alert">{contactErrors.email}</p>
              ) : null}
            </div>

            <div className="services-request__field services-request__fieldFull">
              <label className="field__label" htmlFor="address">
                Address *
              </label>
              <input
                id="address"
                className="field__input"
                value={values.address}
                onChange={(e) => setValues((v) => ({ ...v, address: e.target.value }))}
                required
              />
            </div>

            <div className="services-request__field services-request__fieldFull">
              <label className="field__label" htmlFor="notes">
                Additional notes (optional)
              </label>
              <textarea
                id="notes"
                className="field__input services-request__textarea"
                value={values.notes}
                onChange={(e) => setValues((v) => ({ ...v, notes: e.target.value }))}
                rows={4}
              />
            </div>
          </div>

          <div className="services-request__actions">
            <button className="btn btn--gold btn--lg" type="submit" disabled={!canSubmit}>
              {submitting ? 'Submitting…' : 'Submit Request'}
            </button>
          </div>

          <div className="machinery-rental__pageFoot">
            <p className="machinery-rental__pageFootNote">
              Consultations depend on officer availability in your district and admin confirmation. We aim
              to follow up within 24 hours.
            </p>
            <p className="machinery-rental__pageFootNote">
              This is a government-led community service. If you are happy with the support, you may
              offer a voluntary tip to the assigned officer as a kind gesture.
            </p>
            <Link
              to="/services/my-consultation-requests"
              className="btn btn--outline btn--sm machinery-rental__pageFootLink"
            >
              My consultation requests
            </Link>
          </div>

          {success ? (
            <div className="services-request__alert services-request__alert--success">
              {success}
            </div>
          ) : null}
          {error ? (
            <div className="services-request__alert services-request__alert--error">
              {error}
            </div>
          ) : null}
          </form>

          </div>
        </div>
      </div>
    </div>
  )
}

