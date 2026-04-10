import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import { isValidEmail, normalizePhone } from '../../utils/registrationFieldErrors'

type MachineryGroupId =
  | 'tractors-land-prep'
  | 'harvesting-processing'
  | 'planting-cultivation'
  | 'irrigation-spraying'
  | 'other-equipment'

type CatalogItem = {
  id: string
  groupId: MachineryGroupId
  label: string
  description: string
  imageSrc: string
  dailyRate?: number
}

type CatalogGroup = {
  id: MachineryGroupId
  title: string
  items: CatalogItem[]
}

const AVAILABILITY_DEBOUNCE_MS = 450

const PREFERRED_TIMES = [
  'All day',
  'Morning (6:00 - 12:00)',
  'Afternoon (12:00 - 18:00)',
  'Evening (18:00 - 21:00)',
] as const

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

type RentalFieldKey =
  | 'equipmentId'
  | 'startDate'
  | 'durationDays'
  | 'quantity'
  | 'preferredTime'
  | 'district'
  | 'contactName'
  | 'phone'
  | 'email'
  | 'farmAddress'
  | 'notes'

type RentalFieldErrors = Partial<Record<RentalFieldKey, string>>

function GroupIcon({ groupId }: { groupId: MachineryGroupId }) {
  const common = {
    className: 'machinery-rental__equipIcon',
    width: 40,
    height: 40,
    viewBox: '0 0 48 48',
    fill: 'none' as const,
    xmlns: 'http://www.w3.org/2000/svg',
    'aria-hidden': true as const,
  }

  switch (groupId) {
    case 'tractors-land-prep':
      return (
        <svg {...common}>
          <path
            d="M8 32h6l2-8h14l2 8h8v4H8v-4z"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <circle cx={14} cy={36} r={3} stroke="currentColor" strokeWidth={2} />
          <circle cx={34} cy={36} r={3} stroke="currentColor" strokeWidth={2} />
          <path d="M16 12h16v6H16z" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
        </svg>
      )
    case 'harvesting-processing':
      return (
        <svg {...common}>
          <path
            d="M8 30h8l2-6h12l2 6h8v4H8v-4z"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <circle cx={15} cy={36} r={3} stroke="currentColor" strokeWidth={2} />
          <circle cx={33} cy={36} r={3} stroke="currentColor" strokeWidth={2} />
          <path d="M18 18h12M18 14h12" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </svg>
      )
    case 'planting-cultivation':
      return (
        <svg {...common}>
          <path d="M24 8v10M18 14h12" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
          <path
            d="M14 28h20l2 8H12l2-8z"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <circle cx={18} cy={36} r={2.5} stroke="currentColor" strokeWidth={2} />
          <circle cx={30} cy={36} r={2.5} stroke="currentColor" strokeWidth={2} />
        </svg>
      )
    case 'irrigation-spraying':
      return (
        <svg {...common}>
          <path
            d="M12 20c8-6 16-6 24 0"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <circle cx={24} cy={14} r={4} stroke="currentColor" strokeWidth={2} />
          <path d="M10 28h28v6H10z" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />
          <path d="M16 34v6M24 34v6M32 34v6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </svg>
      )
    case 'other-equipment':
    default:
      return (
        <svg {...common}>
          <circle cx={24} cy={18} r={6} stroke="currentColor" strokeWidth={2} />
          <path
            d="M12 36c4-8 20-8 24 0"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
          />
          <path d="M18 28h12" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
        </svg>
      )
  }
}

export default function MachineryRental() {
  const todayISO = useMemo(() => {
    const d = new Date()
    const yyyy = d.getFullYear()
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    return `${yyyy}-${mm}-${dd}`
  }, [])

  const [catalog, setCatalog] = useState<CatalogGroup[] | null>(null)
  const [catalogError, setCatalogError] = useState<string | null>(null)

  const [equipmentId, setEquipmentId] = useState('')
  const [startDate, setStartDate] = useState(todayISO)
  const [durationDays, setDurationDays] = useState(1)
  const [quantity, setQuantity] = useState(1)
  const [preferredTime, setPreferredTime] = useState<(typeof PREFERRED_TIMES)[number] | ''>('')
  const [district, setDistrict] = useState('')
  const [contactName, setContactName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [farmAddress, setFarmAddress] = useState('')
  const [notes, setNotes] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [submitAttempted, setSubmitAttempted] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [touched, setTouched] = useState<Partial<Record<RentalFieldKey, boolean>>>({})
  const [brokenEquipmentImages, setBrokenEquipmentImages] = useState<Record<string, boolean>>({})

  const [availability, setAvailability] = useState<{
    loading: boolean
    result: 'unknown' | 'available' | 'unavailable' | 'error'
    message?: string
  }>({ loading: false, result: 'unknown' })

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(apiUrl('/api/services/machinery-catalog'))
        const data = (await res.json().catch(() => null)) as { groups?: CatalogGroup[] } | null
        if (!res.ok || !data?.groups?.length) {
          if (!cancelled) setCatalogError('Could not load machinery catalog. Please refresh.')
          return
        }
        if (!cancelled) {
          setCatalog(data.groups)
          setCatalogError(null)
        }
      } catch {
        if (!cancelled) setCatalogError('Could not load machinery catalog. Please refresh.')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (
      !equipmentId ||
      !district ||
      !startDate ||
      durationDays < 1 ||
      durationDays > 30 ||
      quantity < 1 ||
      quantity > 20
    ) {
      setAvailability({ loading: false, result: 'unknown' })
      return
    }
    let cancelled = false
    const tid = window.setTimeout(() => {
      if (cancelled) return
      setAvailability({ loading: true, result: 'unknown' })
      ;(async () => {
        try {
          const qs = new URLSearchParams({
            equipmentId,
            district,
            startDate,
            durationDays: String(durationDays),
            quantity: String(quantity),
          })
          const res = await fetch(apiUrl(`/api/services/machinery-availability?${qs}`), {
            credentials: 'include',
          })
          const data = (await res.json().catch(() => null)) as
            | { available?: boolean; message?: string }
            | null
          if (cancelled) return
          if (!res.ok) {
            setAvailability({
              loading: false,
              result: 'error',
              message: data?.message || 'Could not verify availability.',
            })
            return
          }
          if (data?.available === true) {
            setAvailability({ loading: false, result: 'available' })
          } else {
            setAvailability({
              loading: false,
              result: 'unavailable',
              message:
                data?.message ||
                'No capacity left for this equipment in your district for the dates you selected.',
            })
          }
        } catch {
          if (!cancelled) {
            setAvailability({
              loading: false,
              result: 'error',
              message: 'Could not verify availability.',
            })
          }
        }
      })()
    }, AVAILABILITY_DEBOUNCE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(tid)
    }
  }, [equipmentId, district, startDate, durationDays, quantity])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitAttempted(true)
    setTouched({
      equipmentId: true,
      startDate: true,
      durationDays: true,
      quantity: true,
      preferredTime: true,
      district: true,
      contactName: true,
      phone: true,
      email: true,
      farmAddress: true,
      notes: true,
    })
    if (Object.keys(fieldErrors).length > 0) {
      setError('Please fix the highlighted fields and try again.')
      return
    }
    if (availabilityBlocksSubmit) {
      setError('Selected dates are not currently available for this district and equipment.')
      return
    }
    setSubmitting(true)
    setError(null)
    setSuccess(null)
    try {
      const res = await fetch(apiUrl('/api/services/machinery-rental-requests'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          equipmentId,
          startDate,
          durationDays,
          quantity,
          preferredTime,
          district,
          contactName: contactName.trim(),
          phone: normalizePhone(phone),
          email: email.trim(),
          farmAddress: farmAddress.trim(),
          notes: notes.trim(),
        }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Could not submit rental request.')
        return
      }
      setSuccess('Rental request submitted. We will confirm availability within 24 hours.')
    } catch (err) {
      const network =
        err instanceof TypeError &&
        /failed to fetch|networkerror|load failed/i.test(String(err.message))
      setError(
        network
          ? 'Network error — ensure the backend is running and you are logged in.'
          : 'Could not submit request. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const schedulingCompleteForCapacity = Boolean(
    equipmentId &&
      district &&
      startDate &&
      durationDays >= 1 &&
      durationDays <= 30 &&
      quantity >= 1 &&
      quantity <= 20,
  )

  const availabilityBlocksSubmit =
    schedulingCompleteForCapacity &&
    (availability.loading || availability.result === 'unavailable')

  const fieldErrors = useMemo<RentalFieldErrors>(() => {
    const next: RentalFieldErrors = {}

    if (!equipmentId) next.equipmentId = 'Please select machinery & equipment.'
    if (!startDate) next.startDate = 'Start date is required.'
    else if (startDate < todayISO) next.startDate = 'Start date cannot be in the past.'

    if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30) {
      next.durationDays = 'Duration must be between 1 and 30 days.'
    }
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      next.quantity = 'Quantity must be between 1 and 20.'
    }

    if (!preferredTime) next.preferredTime = 'Please select a preferred time.'
    if (!district) next.district = 'Please select a district.'
    else if (!districts.includes(district as (typeof districts)[number])) {
      next.district = 'Please select a valid district.'
    }

    const trimmedName = contactName.trim()
    if (!trimmedName) next.contactName = 'Your name is required.'
    else if (/\d/.test(trimmedName)) next.contactName = 'Name cannot contain numbers.'

    const normalizedPhone = normalizePhone(phone)
    if (!normalizedPhone) next.phone = 'Phone number is required.'
    else if (normalizedPhone.replace(/\D/g, '').length !== 10) {
      next.phone = 'Enter a valid 10-digit phone number.'
    }

    if (!email.trim()) next.email = 'Email is required.'
    else if (!isValidEmail(email)) next.email = 'Enter a valid email.'

    if (!farmAddress.trim()) next.farmAddress = 'Farm address is required.'
    if (notes.length > 500) next.notes = 'Additional notes cannot exceed 500 characters.'

    return next
  }, [
    contactName,
    district,
    durationDays,
    email,
    equipmentId,
    farmAddress,
    notes,
    phone,
    preferredTime,
    quantity,
    startDate,
    todayISO,
  ])

  const canSubmit =
    equipmentId &&
    startDate &&
    preferredTime &&
    district &&
    contactName.trim() &&
    phone.trim() &&
    email.trim() &&
    farmAddress.trim() &&
    durationDays >= 1 &&
    durationDays <= 30 &&
    quantity >= 1 &&
    quantity <= 20 &&
    Object.keys(fieldErrors).length === 0 &&
    !catalogError &&
    !availabilityBlocksSubmit

  const selectedEquipment = useMemo(
    () => catalog?.flatMap((group) => group.items).find((item) => item.id === equipmentId) ?? null,
    [catalog, equipmentId],
  )
  const selectedDailyRate = selectedEquipment?.dailyRate ?? 0
  const estimatedTotal = selectedDailyRate * quantity * durationDays
  const lkrMoney = useMemo(
    () =>
      new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        maximumFractionDigits: 0,
      }),
    [],
  )

  return (
    <div className="services-request machinery-rental machinery-rental--page services-request--page">
      <div className="services-request__page">
        <header className="services-request__pageHero">
          <h1 className="services-request__pageTitle">Rent Machinery &amp; Equipment</h1>
          <p className="services-request__pageLead">
            Browse available machinery by category, select what you need, then tell us when and where you need it.
          </p>
        </header>

        <div className="services-request__layout machinery-rental__layout">
          <div className="services-request__card">
            <form onSubmit={onSubmit}>
            <fieldset className="machinery-rental__equipFieldset">
              <legend className="field__label machinery-rental__equipLegend">Choose machinery &amp; equipment *</legend>
              {catalogError ? (
                <div className="services-request__alert services-request__alert--error">{catalogError}</div>
              ) : !catalog ? (
                <p className="services-request__listHint">Loading catalog…</p>
              ) : (
                catalog.map((group) => (
                  <section key={group.id} className="machinery-rental__equipSection">
                    <h3 className="machinery-rental__equipSectionTitle">{group.title}</h3>
                    <div className="machinery-rental__equipGrid">
                      {group.items.map((item) => {
                        const selected = equipmentId === item.id
                        return (
                          <button
                            key={item.id}
                            type="button"
                            className={`machinery-rental__equipCard${selected ? ' machinery-rental__equipCard--selected' : ''}`}
                            onClick={() => {
                              setEquipmentId(item.id)
                              setTouched((prev) => ({ ...prev, equipmentId: true }))
                            }}
                          >
                            <div className="machinery-rental__equipMedia">
                              {item.imageSrc && !brokenEquipmentImages[item.id] ? (
                                <img
                                  className="machinery-rental__equipImg"
                                  src={item.imageSrc}
                                  alt=""
                                  onError={() =>
                                    setBrokenEquipmentImages((prev) => ({ ...prev, [item.id]: true }))
                                  }
                                />
                              ) : (
                                <span className="machinery-rental__equipIconWrap">
                                  <GroupIcon groupId={item.groupId} />
                                </span>
                              )}
                            </div>
                            <div className="machinery-rental__equipCardBody">
                              <span className="machinery-rental__equipTitle">{item.label}</span>
                              <span className="machinery-rental__equipDesc">{item.description}</span>
                              <span className="machinery-rental__equipDesc machinery-rental__equipRate">
                                Rate: {lkrMoney.format(item.dailyRate ?? 0)} / day
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                ))
              )}
            </fieldset>
            {(submitAttempted || touched.equipmentId) && fieldErrors.equipmentId ? (
              <p className="field__error" role="alert">
                {fieldErrors.equipmentId}
              </p>
            ) : null}

            <div className="services-request__grid services-request__grid3 machinery-rental__formGrid">
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-start">
                  Start date *
                </label>
                <input
                  id="mr-start"
                  className="field__input"
                  type="date"
                  min={todayISO}
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, startDate: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.startDate) && fieldErrors.startDate)}
                  required
                />
                {(submitAttempted || touched.startDate) && fieldErrors.startDate ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.startDate}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-duration">
                  Duration (days) *
                </label>
                <input
                  id="mr-duration"
                  className="field__input"
                  type="number"
                  min={1}
                  max={30}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                  onBlur={() => setTouched((prev) => ({ ...prev, durationDays: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.durationDays) && fieldErrors.durationDays)}
                  required
                />
                {(submitAttempted || touched.durationDays) && fieldErrors.durationDays ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.durationDays}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-quantity">
                  Quantity *
                </label>
                <input
                  id="mr-quantity"
                  className="field__input"
                  type="number"
                  min={1}
                  max={20}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                  onBlur={() => setTouched((prev) => ({ ...prev, quantity: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.quantity) && fieldErrors.quantity)}
                  required
                />
                {(submitAttempted || touched.quantity) && fieldErrors.quantity ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.quantity}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-time">
                  Preferred time *
                </label>
                <select
                  id="mr-time"
                  className="field__input"
                  value={preferredTime}
                  onChange={(e) =>
                    setPreferredTime(e.target.value as (typeof PREFERRED_TIMES)[number] | '')
                  }
                  onBlur={() => setTouched((prev) => ({ ...prev, preferredTime: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.preferredTime) && fieldErrors.preferredTime)}
                  required
                >
                  <option value="">-- Select --</option>
                  {PREFERRED_TIMES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                {(submitAttempted || touched.preferredTime) && fieldErrors.preferredTime ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.preferredTime}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-district">
                  District *
                </label>
                <select
                  id="mr-district"
                  className="field__input"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, district: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.district) && fieldErrors.district)}
                  required
                >
                  <option value="">-- Choose district --</option>
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                {(submitAttempted || touched.district) && fieldErrors.district ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.district}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="machinery-rental__notice" role="status" aria-live="polite">
              <p className="machinery-rental__noticeText">
                {selectedEquipment
                  ? `Price: ${lkrMoney.format(selectedDailyRate)} per day x ${quantity} unit${quantity === 1 ? '' : 's'} x ${durationDays} day${durationDays === 1 ? '' : 's'} = ${lkrMoney.format(estimatedTotal)}`
                  : 'Select equipment to view price estimate.'}
              </p>
            </div>

            {schedulingCompleteForCapacity ? (
              <div
                className="machinery-rental__notice"
                role="status"
                aria-live="polite"
              >
                {availability.loading ? (
                  <p className="machinery-rental__noticeText">Checking capacity for your district and dates…</p>
                ) : availability.result === 'unavailable' ? (
                  <p className="machinery-rental__noticeText machinery-rental__noticeText--error">
                    {availability.message}
                  </p>
                ) : availability.result === 'available' ? (
                  <p className="machinery-rental__noticeText">This date range looks available for your district.</p>
                ) : availability.result === 'error' ? (
                  <p className="machinery-rental__noticeText">
                    {availability.message} You can still try to submit; the server will validate.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="services-request__divider" />
            <h3 className="services-request__sectionTitle">Contact details *</h3>

            <div className="services-request__grid services-request__grid3">
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-name">
                  Your name *
                </label>
                <input
                  id="mr-name"
                  className="field__input"
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, contactName: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.contactName) && fieldErrors.contactName)}
                  required
                />
                {(submitAttempted || touched.contactName) && fieldErrors.contactName ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.contactName}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-phone">
                  Phone *
                </label>
                <input
                  id="mr-phone"
                  className="field__input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.phone) && fieldErrors.phone)}
                  required
                />
                {(submitAttempted || touched.phone) && fieldErrors.phone ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.phone}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field">
                <label className="field__label" htmlFor="mr-email">
                  Email *
                </label>
                <input
                  id="mr-email"
                  className="field__input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.email) && fieldErrors.email)}
                  required
                />
                {(submitAttempted || touched.email) && fieldErrors.email ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field services-request__fieldFull">
                <label className="field__label" htmlFor="mr-address">
                  Farm address *
                </label>
                <input
                  id="mr-address"
                  className="field__input"
                  value={farmAddress}
                  onChange={(e) => setFarmAddress(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, farmAddress: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.farmAddress) && fieldErrors.farmAddress)}
                  required
                />
                {(submitAttempted || touched.farmAddress) && fieldErrors.farmAddress ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.farmAddress}
                  </p>
                ) : null}
              </div>
              <div className="services-request__field services-request__fieldFull">
                <label className="field__label" htmlFor="mr-notes">
                  Additional notes
                </label>
                <textarea
                  id="mr-notes"
                  className="field__input services-request__textarea"
                  rows={3}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  onBlur={() => setTouched((prev) => ({ ...prev, notes: true }))}
                  aria-invalid={Boolean((submitAttempted || touched.notes) && fieldErrors.notes)}
                />
                {(submitAttempted || touched.notes) && fieldErrors.notes ? (
                  <p className="field__error" role="alert">
                    {fieldErrors.notes}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="services-request__actions">
              <button className="btn btn--gold btn--lg" type="submit" disabled={!canSubmit || submitting}>
                {submitting ? 'Submitting…' : 'Request rental'}
              </button>
            </div>

            <div className="machinery-rental__pageFoot">
              <p className="machinery-rental__pageFootNote">
                Rentals subject to district capacity and admin confirmation. We aim to confirm within 24 hours.
              </p>
              <Link to="/services/my-machinery-rentals" className="btn btn--outline btn--sm machinery-rental__pageFootLink">
                My machinery rentals
              </Link>
            </div>

            {success ? (
              <div className="services-request__alert services-request__alert--success">
                <p>{success}</p>
                <Link to="/services/my-machinery-rentals" className="btn btn--outline btn--sm machinery-rental__successLink">
                  View my machinery rentals
                </Link>
              </div>
            ) : null}
            {error ? <div className="services-request__alert services-request__alert--error">{error}</div> : null}
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}
