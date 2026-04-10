import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'

type SellerMe = {
  id: string
  name: string
  businessName?: string
  email: string
  phone: string
  status: 'pending' | 'approved' | 'rejected'
}

export default function SellerDashboard() {
  const [me, setMe] = useState<SellerMe | null>(null)
  const [meLoading, setMeLoading] = useState(true)
  const [meError, setMeError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const [category, setCategory] = useState<'paddy-seeds' | 'agri-tools'>('paddy-seeds')
  const [name, setName] = useState('')
  const [shortDescription, setShortDescription] = useState('')
  const [unitLabel, setUnitLabel] = useState('')
  const [unitStep, setUnitStep] = useState('1')
  const [sellerBasePricePerUnit, setSellerBasePricePerUnit] = useState('')
  const [initialQtyUnits, setInitialQtyUnits] = useState('')
  const [imageSrc, setImageSrc] = useState('')
  const [highlightsText, setHighlightsText] = useState('')

  const loadMe = useCallback(async () => {
    setMeError(null)
    setMeLoading(true)
    try {
      const res = await fetch(apiUrl('/api/seller/me'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as { seller?: SellerMe; message?: string } | null
      if (!res.ok) {
        setMe(null)
        setMeError(data?.message || 'Could not load account.')
        return
      }
      setMe(data?.seller ?? null)
    } catch {
      setMe(null)
      setMeError('Could not load account.')
    } finally {
      setMeLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadMe()
  }, [loadMe])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitError(null)
    const step = parseFloat(unitStep)
    const base = parseFloat(sellerBasePricePerUnit)
    const qty = parseFloat(initialQtyUnits)
    if (!name.trim() || !shortDescription.trim() || !unitLabel.trim()) {
      setSubmitError('Name, description, and unit label are required.')
      return
    }
    if (!Number.isFinite(step) || step <= 0) {
      setSubmitError('Unit step must be a number greater than zero.')
      return
    }
    if (!Number.isFinite(base) || base < 0) {
      setSubmitError('Your base price per unit must be zero or positive.')
      return
    }
    if (!Number.isFinite(qty) || qty < 0) {
      setSubmitError('Quantity must be zero or positive.')
      return
    }

    const highlights = highlightsText
      .split(/\n|,/)
      .map((s) => s.trim())
      .filter(Boolean)

    setSubmitting(true)
    try {
      const res = await fetch(apiUrl('/api/seller/agri-listings'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: name.trim(),
          shortDescription: shortDescription.trim(),
          category,
          unitLabel: unitLabel.trim(),
          unitStep: step,
          sellerBasePricePerUnit: base,
          initialQtyUnits: qty,
          imageSrc: imageSrc.trim(),
          specs: [],
          highlights,
        }),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setSubmitError(data?.message || 'Could not submit listing.')
        return
      }
      setName('')
      setShortDescription('')
      setUnitLabel('')
      setUnitStep('1')
      setSellerBasePricePerUnit('')
      setInitialQtyUnits('')
      setImageSrc('')
      setHighlightsText('')
    } finally {
      setSubmitting(false)
    }
  }

  if (meLoading) {
    return (
      <div className="user-dash__panel">
        <p className="admin-users__muted">Loading account…</p>
      </div>
    )
  }

  return (
    <div className="user-dash__panel">
      {meError ? (
        <p className="admin-users__banner admin-users__banner--error" role="alert">
          {meError}
        </p>
      ) : null}

      {me ? (
        <section className="admin-users" style={{ marginTop: '0.5rem' }}>
          <p className="admin-users__muted" style={{ marginBottom: '1rem' }}>
            <Link className="fs-link" to="/seller/submissions">
              View my submissions →
            </Link>
          </p>
          <h2 className="admin-shell__title" style={{ fontSize: '1.15rem', marginBottom: '0.75rem' }}>
            Submit a product (Seeds or Agri tools)
          </h2>
          <p className="admin-users__muted" style={{ marginBottom: '1rem' }}>
            Set your <strong>base price per unit</strong> (what you expect to receive). After approval,
            the storefront price includes the platform commission. Products appear in the public store
            only after admin review.
          </p>

          <form className="form" onSubmit={onSubmit} style={{ maxWidth: '36rem' }}>
            {submitError ? (
              <p className="auth__formError" role="alert">
                {submitError}
              </p>
            ) : null}

            <div className="field">
              <label className="field__label" htmlFor="sd-category">
                Category
              </label>
              <select
                id="sd-category"
                className="field__input"
                value={category}
                onChange={(ev) =>
                  setCategory(ev.target.value === 'agri-tools' ? 'agri-tools' : 'paddy-seeds')
                }
              >
                <option value="paddy-seeds">Paddy seeds</option>
                <option value="agri-tools">Agricultural tools</option>
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sd-name">
                Product name
              </label>
              <input
                id="sd-name"
                className="field__input"
                value={name}
                onChange={(ev) => setName(ev.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sd-desc">
                Short description
              </label>
              <textarea
                id="sd-desc"
                className="field__input"
                rows={3}
                value={shortDescription}
                onChange={(ev) => setShortDescription(ev.target.value)}
                required
              />
            </div>

            <div className="sellerGrid2" style={{ display: 'grid', gap: '0.75rem' }}>
              <div className="field">
                <label className="field__label" htmlFor="sd-unit">
                  Unit label
                </label>
                <input
                  id="sd-unit"
                  className="field__input"
                  placeholder="e.g. 5 kg bag"
                  value={unitLabel}
                  onChange={(ev) => setUnitLabel(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sd-step">
                  Unit step
                </label>
                <input
                  id="sd-step"
                  className="field__input"
                  type="number"
                  min={0.01}
                  step="any"
                  value={unitStep}
                  onChange={(ev) => setUnitStep(ev.target.value)}
                  required
                />
              </div>
            </div>

            <div className="sellerGrid2" style={{ display: 'grid', gap: '0.75rem' }}>
              <div className="field">
                <label className="field__label" htmlFor="sd-base">
                  Your base price (Rs / unit)
                </label>
                <input
                  id="sd-base"
                  className="field__input"
                  type="number"
                  min={0}
                  step="0.01"
                  value={sellerBasePricePerUnit}
                  onChange={(ev) => setSellerBasePricePerUnit(ev.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="sd-qty">
                  Quantity in stock (units)
                </label>
                <input
                  id="sd-qty"
                  className="field__input"
                  type="number"
                  min={0}
                  step="1"
                  value={initialQtyUnits}
                  onChange={(ev) => setInitialQtyUnits(ev.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sd-img">
                Image URL (optional)
              </label>
              <input
                id="sd-img"
                className="field__input"
                type="url"
                placeholder="/agri-products/…"
                value={imageSrc}
                onChange={(ev) => setImageSrc(ev.target.value)}
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="sd-high">
                Highlights (optional, one per line or comma-separated)
              </label>
              <textarea
                id="sd-high"
                className="field__input"
                rows={2}
                value={highlightsText}
                onChange={(ev) => setHighlightsText(ev.target.value)}
              />
            </div>

            <button className="btn btn--gold" type="submit" disabled={submitting}>
              {submitting ? 'Submitting…' : 'Submit for review'}
            </button>
          </form>
        </section>
      ) : null}
    </div>
  )
}
