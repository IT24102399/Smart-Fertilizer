import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import {
  ServiceRequestsHubNav,
  canCancelRental,
  formatRentalTableDate,
  machineryEquipmentDisplay,
  rentalStatusDisplay,
  type MachineryRentalRow,
} from './serviceRequestsShared'

export default function MyMachineryRentalRequests() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [rentalLoadError, setRentalLoadError] = useState<string | null>(null)
  const [rentals, setRentals] = useState<MachineryRentalRow[]>([])
  const [rentalViewId, setRentalViewId] = useState<string | null>(null)
  const [rentalDetail, setRentalDetail] = useState<MachineryRentalRow | null>(null)
  const [rentalDetailLoading, setRentalDetailLoading] = useState(false)
  const [rentalDetailError, setRentalDetailError] = useState<string | null>(null)
  const [rentalCancellingId, setRentalCancellingId] = useState<string | null>(null)

  const loadRentals = useCallback(async () => {
    setError(null)
    setRentalLoadError(null)
    try {
      const rRes = await fetch(apiUrl('/api/services/machinery-rental-requests'), { credentials: 'include' })
      const rData = (await rRes.json().catch(() => null)) as
        | { requests?: MachineryRentalRow[]; message?: string }
        | null

      if (rRes.ok && Array.isArray(rData?.requests)) {
        setRentals(rData.requests)
      } else {
        setRentals([])
        setRentalLoadError(rData?.message || 'Could not load machinery rental requests.')
      }
    } catch {
      setError('Could not load your machinery rental requests.')
      setRentals([])
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      await loadRentals()
      if (!cancelled) setLoading(false)
    })()
    return () => {
      cancelled = true
    }
  }, [loadRentals])

  useEffect(() => {
    if (!rentalViewId) {
      setRentalDetail(null)
      setRentalDetailError(null)
      return
    }
    let cancelled = false
    setRentalDetailLoading(true)
    setRentalDetailError(null)
    ;(async () => {
      try {
        const res = await fetch(apiUrl(`/api/services/machinery-rental-requests/${rentalViewId}`), {
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as
          | { request?: MachineryRentalRow; message?: string }
          | null
        if (cancelled) return
        if (!res.ok) {
          setRentalDetailError(data?.message || 'Could not load details.')
          setRentalDetail(null)
          return
        }
        setRentalDetail(data?.request ?? null)
      } catch {
        if (!cancelled) setRentalDetailError('Could not load details.')
      } finally {
        if (!cancelled) setRentalDetailLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [rentalViewId])

  useEffect(() => {
    if (!rentalViewId) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRentalViewId(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [rentalViewId])

  async function onRentalCancel(id: string) {
    if (!canCancelRental(rentals.find((r) => r.id === id)?.status ?? '')) return
    if (!window.confirm('Cancel this machinery rental request?')) return
    setRentalCancellingId(id)
    setRentalLoadError(null)
    try {
      const res = await fetch(apiUrl(`/api/services/machinery-rental-requests/${id}/cancel`), {
        method: 'PATCH',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setRentalLoadError(data?.message || 'Could not cancel request.')
        return
      }
      await loadRentals()
      setRentalViewId(null)
    } catch {
      setRentalLoadError('Could not cancel request.')
    } finally {
      setRentalCancellingId(null)
    }
  }

  const rd = rentalDetail

  return (
    <div className="services-request">
      <div className="services-request__myRequests">
        <div className="services-request__card">
          <ServiceRequestsHubNav />
          <h2 className="services-request__requestsTableTitle">My machinery rental requests</h2>
          <div className="services-request__requestsTableRule" aria-hidden />
          <p className="services-request__emptyLead">
            Equipment rental requests you submit are saved to your account.{' '}
            <Link to="/services/my-consultation-requests" className="services-request__inlineLink">
              View consultation requests
            </Link>
            .
          </p>

          {loading ? (
            <p className="services-request__listHint">Loading…</p>
          ) : error ? (
            <div className="services-request__alert services-request__alert--error">{error}</div>
          ) : (
            <>
              {rentalLoadError ? (
                <div className="services-request__alert services-request__alert--error">{rentalLoadError}</div>
              ) : null}
              {rentals.length === 0 ? (
                <p className="services-request__listHint">
                  No machinery rentals yet.{' '}
                  <Link to="/services/machinery">Request equipment</Link>
                </p>
              ) : (
                <div className="services-request__requestsTableWrap">
                  <table className="services-request__requestsTable">
                    <thead>
                      <tr>
                        <th scope="col">Equipment</th>
                        <th scope="col">Start</th>
                        <th scope="col">Duration</th>
                        <th scope="col">District</th>
                        <th scope="col">Status</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rentals.map((r) => {
                        const { label, badge } = rentalStatusDisplay(r.status)
                        return (
                          <tr key={r.id}>
                            <td>{machineryEquipmentDisplay(r)}</td>
                            <td>{formatRentalTableDate(r)}</td>
                            <td>
                              {r.durationDays} day{r.durationDays === 1 ? '' : 's'}
                            </td>
                            <td>{r.district}</td>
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
                                  onClick={() => setRentalViewId(r.id)}
                                >
                                  View
                                </button>
                                {canCancelRental(r.status) ? (
                                  <button
                                    type="button"
                                    className="services-request__tableActionLink services-request__tableActionLink--danger"
                                    disabled={rentalCancellingId === r.id}
                                    onClick={() => onRentalCancel(r.id)}
                                  >
                                    {rentalCancellingId === r.id ? 'Cancelling…' : 'Cancel'}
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
            </>
          )}
        </div>
      </div>

      {rentalViewId ? (
        <div
          className="services-request__modalOverlay services-request__modalOverlay--detail"
          role="dialog"
          aria-modal="true"
          aria-labelledby="machinery-rental-detail-title"
          onClick={() => setRentalViewId(null)}
        >
          <div
            className="services-request__modal services-request__modal--detail"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="services-request__modalHeader">
              <h3 id="machinery-rental-detail-title" className="services-request__modalTitle">
                Machinery rental details
              </h3>
              <button
                type="button"
                className="services-request__modalClose"
                aria-label="Close"
                onClick={() => setRentalViewId(null)}
              >
                ×
              </button>
            </div>
            {rentalDetailLoading ? (
              <p className="services-request__listHint">Loading details…</p>
            ) : rentalDetailError ? (
              <div className="services-request__alert services-request__alert--error">{rentalDetailError}</div>
            ) : rd ? (
              <div className="services-request__detailRich services-request__detailRich--single">
                <div className="services-request__detailCard">
                  <h4 className="services-request__detailCardTitle">Rental</h4>
                  <ul className="services-request__detailListPlain">
                    <li>
                      <strong>Equipment</strong> {machineryEquipmentDisplay(rd)}
                    </li>
                    <li>
                      <strong>Start date</strong> {rd.startDate}
                    </li>
                    <li>
                      <strong>Duration</strong> {rd.durationDays} day{rd.durationDays === 1 ? '' : 's'}
                    </li>
                    <li>
                      <strong>Preferred time</strong> {rd.preferredTime}
                    </li>
                    <li>
                      <strong>District</strong> {rd.district}
                    </li>
                    <li>
                      <strong>Status</strong> {rentalStatusDisplay(rd.status).label}
                    </li>
                  </ul>
                </div>
                <div className="services-request__detailCard">
                  <h4 className="services-request__detailCardTitle">Contact</h4>
                  <ul className="services-request__detailListPlain">
                    <li>
                      <strong>Name</strong> {rd.contactName}
                    </li>
                    <li>
                      <strong>Phone</strong> {rd.phone}
                    </li>
                    <li>
                      <strong>Email</strong> {rd.email}
                    </li>
                    <li>
                      <strong>Farm address</strong> {rd.farmAddress}
                    </li>
                    {rd.notes?.trim() ? (
                      <li>
                        <strong>Notes</strong> {rd.notes}
                      </li>
                    ) : null}
                  </ul>
                </div>
                <div className="services-request__detailFooter">
                  {canCancelRental(rd.status) ? (
                    <button
                      type="button"
                      className="btn btn--danger btn--sm"
                      disabled={rentalCancellingId === rd.id}
                      onClick={() => onRentalCancel(rd.id)}
                    >
                      {rentalCancellingId === rd.id ? 'Cancelling…' : 'Cancel request'}
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}
