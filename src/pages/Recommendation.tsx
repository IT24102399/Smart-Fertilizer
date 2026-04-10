import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiUrl } from '../apiBase'
import './fertilizer/fertilizerStore.css'
import './recommendation.css'

type Zone = 'Wet' | 'Dry' | 'Intermediate'

type NumericKey =
  | 'soilPh'
  | 'totalNPercent'
  | 'availablePMgkg'
  | 'availableKMgkg'
  | 'organicCarbonPercent'
  | 'rainfall30dMm'
  | 'temperatureMeanC'

const numericFields: NumericKey[] = [
  'soilPh',
  'totalNPercent',
  'availablePMgkg',
  'availableKMgkg',
  'organicCarbonPercent',
  'rainfall30dMm',
  'temperatureMeanC',
]

const emptyNumeric: Record<NumericKey, string> = {
  soilPh: '',
  totalNPercent: '',
  availablePMgkg: '',
  availableKMgkg: '',
  organicCarbonPercent: '',
  rainfall30dMm: '',
  temperatureMeanC: '',
}

/** If the API is down, the form still lists districts from a built-in list. */
const FALLBACK_DISTRICTS = [
  'Ampara',
  'Anuradhapura',
  'Badulla',
  'Batticaloa',
  'Colombo',
  'Galle',
  'Gampaha',
  'Hambantota',
  'Jaffna',
  'Kalutara',
  'Kandy',
  'Kegalle',
  'Kilinochchi',
  'Kurunegala',
  'Mannar',
  'Matale',
  'Matara',
  'Monaragala',
  'Mullaitivu',
  'Nuwara Eliya',
  'Polonnaruwa',
  'Puttalam',
  'Ratnapura',
  'Trincomalee',
  'Vavuniya',
]

type FertilizerMeta = {
  districts?: string[]
  agroZones?: string[]
  seasons?: string[]
}

type FertilizerResult = {
  ureaKgHa: number
  tspKgHa: number
  mopKgHa: number
}

export default function Recommendation() {
  const [districts, setDistricts] = useState<string[]>(FALLBACK_DISTRICTS)
  const [district, setDistrict] = useState('')
  const [form, setForm] = useState(emptyNumeric)
  const [season, setSeason] = useState<'maha' | 'yala'>('maha')
  const [zone, setZone] = useState<Zone>('Wet')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<FertilizerResult | null>(null)
  const [loggedIn, setLoggedIn] = useState(false)
  const [saveNote, setSaveNote] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const me = await fetch(apiUrl('/api/auth/me'), { credentials: 'include' })
        if (!cancelled && me.ok) setLoggedIn(true)
      } catch {
        /* ignore */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const r = await fetch(apiUrl('/api/fertilizer/recommend'))
        const data = (await r.json()) as FertilizerMeta & { message?: string; error?: string }
        if (!cancelled && r.ok && Array.isArray(data.districts) && data.districts.length > 0) {
          setDistricts([...data.districts].sort())
        }
      } catch {
        /* keep fallback list */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const setField = useCallback((key: NumericKey, value: string) => {
    setForm((f) => ({ ...f, [key]: value }))
  }, [])

  const reset = useCallback(() => {
    setForm(emptyNumeric)
    setDistrict('')
    setSeason('maha')
    setZone('Wet')
    setResult(null)
    setError(null)
    setSaveNote(null)
  }, [])

  const predict = useCallback(async () => {
    if (!district.trim()) {
      setError('Please select a district.')
      setResult(null)
      return
    }
    for (const f of numericFields) {
      if (form[f].trim() === '') {
        setError('Please fill in all fields before predicting.')
        setResult(null)
        return
      }
    }

    const body = {
      district: district.trim(),
      agroZone: zone,
      season,
      soilPh: parseFloat(form.soilPh),
      totalNPercent: parseFloat(form.totalNPercent),
      availablePMgkg: parseFloat(form.availablePMgkg),
      availableKMgkg: parseFloat(form.availableKMgkg),
      organicCarbonPercent: parseFloat(form.organicCarbonPercent),
      rainfall30dMm: parseFloat(form.rainfall30dMm),
      temperatureMeanC: parseFloat(form.temperatureMeanC),
    }

    setError(null)
    setSaveNote(null)
    setLoading(true)
    try {
      const response = await fetch(apiUrl('/api/fertilizer/recommend'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = (await response.json()) as {
        error?: string
        message?: string
        hint?: string
        ureaKgHa?: number
        tspKgHa?: number
        mopKgHa?: number
      }
      if (!response.ok) {
        const msg =
          data.error ||
          data.message ||
          (response.status === 503
            ? 'Recommendation service is temporarily unavailable. Please try again in a moment.'
            : `Request failed (${response.status})`)
        setError(msg)
        setResult(null)
        return
      }
      if (
        typeof data.ureaKgHa !== 'number' ||
        typeof data.tspKgHa !== 'number' ||
        typeof data.mopKgHa !== 'number'
      ) {
        setError('Unexpected response from server.')
        setResult(null)
        return
      }
      setResult({
        ureaKgHa: data.ureaKgHa,
        tspKgHa: data.tspKgHa,
        mopKgHa: data.mopKgHa,
      })

      if (loggedIn) {
        const saveRes = await fetch(apiUrl('/api/fertilizer/recommendations/me'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...body,
            ureaKgHa: data.ureaKgHa,
            tspKgHa: data.tspKgHa,
            mopKgHa: data.mopKgHa,
          }),
        })
        if (saveRes.ok) {
          setSaveNote('Saved to your profile.')
        } else {
          setSaveNote(
            'Recommendation received, but it could not be saved to your profile. You can try again from My account.',
          )
        }
      } else {
        setSaveNote('Sign in to save recommendations to your profile.')
      }
    } catch {
      setError('Could not connect to the server. Check your connection and try again.')
      setResult(null)
    } finally {
      setLoading(false)
    }
  }, [district, form, season, zone, loggedIn])

  return (
    <div className="fs-page">
      <nav className="fs-breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span className="fs-breadcrumbs__sep" aria-hidden="true">
          /
        </span>
        <span className="fs-breadcrumbs__current">Fertilizer recommendation</span>
      </nav>

      <header className="fs-hero">
        <div className="fs-hero__titleRow">
          <h1 className="fs-hero__title fs-hero__title--pillUnderline">
            Optimum fertilizer recommendation
          </h1>
        </div>
        <p className="fs-hero__subtitle">
          Enter your district, season, zone, and soil and weather details — get Urea, TSP, and MOP
          rates (kg/ha) for paddy in Sri Lanka.
        </p>
      </header>

      <div className="rec-shell">
        <aside className="rec-sidebar" aria-label="Model information">
          <div className="rec-sidebar__tag">GoviSmart guidance</div>
          <h2 className="rec-sidebar__title">
            Your <span>fertilizer plan</span>
          </h2>
          <p className="rec-sidebar__lead">
            Your district, season, and zone help match you to regional patterns. Together with your
            soil and rainfall inputs, GoviSmart estimates how much Urea, TSP, and MOP to apply per
            hectare — so you can plan purchases and topdressing with clearer numbers.
          </p>
          <div className="rec-model">
            <div className="rec-model__label">How it works</div>
            <div className="rec-model__value">AI-assisted recommendation</div>
          </div>
          <div className="rec-metrics">
            <div className="rec-metric">
              <div className="rec-metric__label">Districts</div>
              <div className="rec-metric__value">25</div>
            </div>
            <div className="rec-metric">
              <div className="rec-metric__label">Seasons</div>
              <div className="rec-metric__value">Maha · Yala</div>
            </div>
            <div className="rec-metric">
              <div className="rec-metric__label">Rates</div>
              <div className="rec-metric__value">kg/ha</div>
            </div>
          </div>
          <p className="rec-sidebar__foot">
            Use results with local agronomy advice and soil testing services.
          </p>
        </aside>

        <div className="rec-main">
          <div className="rec-section-label">Input parameters</div>
          <h3 className="rec-section-title">Location &amp; soil data</h3>

          <div className="rec-form-grid">
            <div className="rec-form-group rec-form-group--full">
              <label htmlFor="rec-district">District</label>
              <select
                id="rec-district"
                className="rec-input"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                aria-label="District"
              >
                <option value="">Select district…</option>
                {districts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-pH">Soil pH</label>
              <input
                id="rec-pH"
                className="rec-input"
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="e.g. 6.5"
                min={0}
                max={14}
                value={form.soilPh}
                onChange={(e) => setField('soilPh', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-N">
                Total nitrogen <span className="rec-unit">%</span>
              </label>
              <input
                id="rec-N"
                className="rec-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="e.g. 0.25"
                value={form.totalNPercent}
                onChange={(e) => setField('totalNPercent', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-P">
                Available phosphorus <span className="rec-unit">mg/kg</span>
              </label>
              <input
                id="rec-P"
                className="rec-input"
                type="number"
                inputMode="numeric"
                placeholder="e.g. 45"
                value={form.availablePMgkg}
                onChange={(e) => setField('availablePMgkg', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-K">
                Available potassium <span className="rec-unit">mg/kg</span>
              </label>
              <input
                id="rec-K"
                className="rec-input"
                type="number"
                inputMode="numeric"
                placeholder="e.g. 150"
                value={form.availableKMgkg}
                onChange={(e) => setField('availableKMgkg', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-OC">
                Organic carbon <span className="rec-unit">%</span>
              </label>
              <input
                id="rec-OC"
                className="rec-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                placeholder="e.g. 0.85"
                value={form.organicCarbonPercent}
                onChange={(e) => setField('organicCarbonPercent', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-rain">
                Rainfall (30 days) <span className="rec-unit">mm</span>
              </label>
              <input
                id="rec-rain"
                className="rec-input"
                type="number"
                inputMode="numeric"
                placeholder="e.g. 120"
                value={form.rainfall30dMm}
                onChange={(e) => setField('rainfall30dMm', e.target.value)}
              />
            </div>
            <div className="rec-form-group">
              <label htmlFor="rec-temp">
                Mean temperature <span className="rec-unit">°C</span>
              </label>
              <input
                id="rec-temp"
                className="rec-input"
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="e.g. 28"
                value={form.temperatureMeanC}
                onChange={(e) => setField('temperatureMeanC', e.target.value)}
              />
            </div>
          </div>

          <div className="rec-divider">
            <span>Season</span>
          </div>
          <div className="rec-form-group rec-form-group--full rec-block">
            <span className="rec-section-label rec-label-block">Paddy season</span>
            <div className="rec-toggle-row" role="group" aria-label="Paddy season">
              {(
                [
                  ['maha', 'Maha'] as const,
                  ['yala', 'Yala'] as const,
                ]
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`rec-toggle ${season === val ? 'rec-toggle--active' : ''}`}
                  onClick={() => setSeason(val)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="rec-divider">
            <span>Agro-climatic zone</span>
          </div>
          <div className="rec-form-group rec-form-group--full rec-block">
            <span className="rec-section-label rec-label-block">Zone</span>
            <div className="rec-toggle-row" role="group" aria-label="Agro-climatic zone">
              {(['Wet', 'Dry', 'Intermediate'] as const).map((z) => (
                <button
                  key={z}
                  type="button"
                  className={`rec-toggle ${zone === z ? 'rec-toggle--active' : ''}`}
                  onClick={() => setZone(z)}
                >
                  {z}
                </button>
              ))}
            </div>
          </div>

          <div className="rec-actions">
            <button
              type="button"
              className="fs-btn-primaryWide"
              onClick={predict}
              disabled={loading}
            >
              {loading ? 'Predicting…' : 'Get fertilizer recommendation'}
            </button>
            {loading ? <span className="rec-spinner" aria-hidden="true" /> : null}
            <button type="button" className="fs-btn-outline" onClick={reset} disabled={loading}>
              Reset
            </button>
          </div>

          <div className={`rec-error ${error ? 'rec-error--visible' : ''}`} role="alert">
            {error}
          </div>

          {result ? (
            <div className="rec-result">
              {saveNote ? (
                <p className="rec-saveNote" role="status">
                  {saveNote}
                  {saveNote === 'Saved to your profile.' ? (
                    <>
                      {' '}
                      <Link className="rec-saveNote__link" to="/profile?section=recommendations">
                        View in My account
                      </Link>
                    </>
                  ) : null}
                </p>
              ) : null}
              <div className="rec-result__label">Recommended application rates (kg/ha)</div>
              <div className="rec-result__cards">
                <div className="rec-r-card">
                  <div className="rec-r-card__label">Urea</div>
                  <div className="rec-r-card__value">{result.ureaKgHa.toFixed(1)}</div>
                  <div className="rec-r-card__unit">kg/ha</div>
                </div>
                <div className="rec-r-card">
                  <div className="rec-r-card__label">TSP</div>
                  <div className="rec-r-card__value">{result.tspKgHa.toFixed(1)}</div>
                  <div className="rec-r-card__unit">kg/ha</div>
                </div>
                <div className="rec-r-card">
                  <div className="rec-r-card__label">MOP</div>
                  <div className="rec-r-card__value">{result.mopKgHa.toFixed(1)}</div>
                  <div className="rec-r-card__unit">kg/ha</div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
