import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'
import {
  adminSellerAddFieldErrors,
  adminSellerCoreFieldErrors,
  type AdminSellerAddFormValues,
  type AdminSellerCoreFields,
} from '../../utils/adminSellerFormErrors'

type SellerRow = {
  id: string
  name: string
  email: string
  phone: string
  status: 'pending' | 'approved' | 'rejected'
  role: 'customer' | 'admin' | 'seller'
  registrationNumber: string
  storeType: string
  onlineStore: string
  contactName: string
  website: string
  addressLine1: string
  city: string
  region: string
  postalCode: string
  country: string
  taxNumber: string
  createdAt?: string
}

export default function AdminSellers() {
  const [sellers, setSellers] = useState<SellerRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [totalSellers, setTotalSellers] = useState<number | null>(null)
  const [searchF, setSearchF] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [addValues, setAddValues] = useState<AdminSellerAddFormValues>({
    name: '',
    email: '',
    phone: '',
    registrationNumber: '',
    storeType: '',
    onlineStore: '',
    contactName: '',
    website: '',
    addressLine1: '',
    city: '',
    region: '',
    postalCode: '',
    country: '',
    taxNumber: '',
    password: '',
    confirmPassword: '',
  })
  const [addTouched, setAddTouched] = useState<
    Partial<Record<keyof AdminSellerAddFormValues, boolean>>
  >({})

  const [updateOpen, setUpdateOpen] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [updateValues, setUpdateValues] = useState<SellerRow | null>(null)
  const [updateTouched, setUpdateTouched] = useState<
    Partial<Record<keyof AdminSellerCoreFields, boolean>>
  >({})

  const emptyAddValues: AdminSellerAddFormValues = {
    name: '',
    email: '',
    phone: '',
    registrationNumber: '',
    storeType: '',
    onlineStore: '',
    contactName: '',
    website: '',
    addressLine1: '',
    city: '',
    region: '',
    postalCode: '',
    country: '',
    taxNumber: '',
    password: '',
    confirmPassword: '',
  }

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/admin/sellers'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { sellers?: SellerRow[]; message?: string }
        | null

      if (!res.ok) {
        setError(data?.message || 'Could not load sellers.')
        setSellers([])
        return
      }

      setSellers(data?.sellers ?? [])

      const statsRes = await fetch(apiUrl('/api/admin/sellers-stats'), { credentials: 'include' })
      const stats = (await statsRes.json().catch(() => null)) as { totalSellers?: number } | null
      setTotalSellers(statsRes.ok && typeof stats?.totalSellers === 'number' ? stats.totalSellers : null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredSellers = useMemo(() => {
    const q = searchF.trim().toLowerCase()
    if (!q) return sellers
    return sellers.filter((s) => {
      const hay = `${s.name} ${s.email} ${s.phone} ${s.registrationNumber} ${s.storeType}`.toLowerCase()
      return hay.includes(q)
    })
  }, [sellers, searchF])

  const addErrors = useMemo(() => adminSellerAddFieldErrors(addValues), [
    addValues.name,
    addValues.email,
    addValues.phone,
    addValues.registrationNumber,
    addValues.storeType,
    addValues.onlineStore,
    addValues.contactName,
    addValues.addressLine1,
    addValues.city,
    addValues.region,
    addValues.postalCode,
    addValues.country,
    addValues.taxNumber,
    addValues.password,
    addValues.confirmPassword,
  ])
  const canAddSubmit = Object.keys(addErrors).length === 0 && !adding

  const updateErrors = useMemo(() => {
    if (!updateValues) return {} as Partial<Record<keyof AdminSellerCoreFields, string>>
    return adminSellerCoreFieldErrors({
      name: updateValues.name,
      email: updateValues.email,
      phone: updateValues.phone,
      registrationNumber: updateValues.registrationNumber,
      storeType: updateValues.storeType,
      onlineStore: updateValues.onlineStore,
      contactName: updateValues.contactName,
      addressLine1: updateValues.addressLine1,
      city: updateValues.city,
      region: updateValues.region,
      postalCode: updateValues.postalCode,
      country: updateValues.country,
      taxNumber: updateValues.taxNumber,
    })
  }, [
    updateValues?.id,
    updateValues?.name,
    updateValues?.email,
    updateValues?.phone,
    updateValues?.registrationNumber,
    updateValues?.storeType,
    updateValues?.onlineStore,
    updateValues?.contactName,
    updateValues?.addressLine1,
    updateValues?.city,
    updateValues?.region,
    updateValues?.postalCode,
    updateValues?.country,
    updateValues?.taxNumber,
  ])

  const canUpdateSubmit =
    Boolean(updateValues) &&
    Object.keys(updateErrors).length === 0 &&
    (!updateValues || updatingId !== updateValues.id)

  function closeUpdate() {
    if (updatingId) return
    setUpdateOpen(false)
    setUpdateValues(null)
    setUpdateError(null)
    setUpdateTouched({})
  }

  function formatDate(iso?: string) {
    if (!iso) return '—'
    try {
      return new Date(iso).toLocaleString()
    } catch {
      return iso
    }
  }

  function openUpdate(row: SellerRow) {
    setUpdateError(null)
    setUpdatingId(null)
    setUpdateTouched({})
    setUpdateValues(row)
    setUpdateOpen(true)
  }

  async function removeSeller(id: string) {
    if (!confirm('Remove this seller from the database? This cannot be undone.')) return
    setDeletingId(id)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/sellers/${id}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Delete failed.')
        return
      }
      setSellers((prev) => prev.filter((s) => s.id !== id))
      setTotalSellers((prev) => (typeof prev === 'number' ? Math.max(0, prev - 1) : prev))
    } finally {
      setDeletingId(null)
    }
  }

  async function saveUpdate(e: FormEvent) {
    e.preventDefault()
    if (!updateValues) return

    setUpdateTouched({
      name: true,
      email: true,
      phone: true,
      registrationNumber: true,
      storeType: true,
      onlineStore: true,
      contactName: true,
      addressLine1: true,
      city: true,
      region: true,
      postalCode: true,
      country: true,
      taxNumber: true,
    })
    if (Object.keys(updateErrors).length > 0) return

    setUpdatingId(updateValues.id)
    setUpdateError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/sellers/${updateValues.id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: updateValues.name.trim(),
          email: updateValues.email.trim(),
          phone: updateValues.phone.trim(),
          registrationNumber: updateValues.registrationNumber.trim(),
          storeType: updateValues.storeType.trim(),
          onlineStore: updateValues.onlineStore.trim(),
          contactName: updateValues.contactName.trim(),
          website: updateValues.website.trim() || '',
          addressLine1: updateValues.addressLine1.trim(),
          city: updateValues.city.trim(),
          region: updateValues.region.trim(),
          postalCode: updateValues.postalCode.trim(),
          country: updateValues.country.trim(),
          taxNumber: updateValues.taxNumber.trim(),
          role: updateValues.role,
          status: updateValues.status,
        }),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; seller?: SellerRow }
        | null

      if (!res.ok) {
        setUpdateError(data?.message || 'Update failed.')
        return
      }

      const updated = data?.seller
      if (!updated) return

      setSellers((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setUpdateOpen(false)
      setUpdateValues(null)
      setUpdateTouched({})
    } finally {
      setUpdatingId(null)
    }
  }

  async function submitAddSeller(e: FormEvent) {
    e.preventDefault()
    setAddError(null)
    setAddTouched({
      name: true,
      email: true,
      phone: true,
      registrationNumber: true,
      storeType: true,
      onlineStore: true,
      contactName: true,
      website: true,
      addressLine1: true,
      city: true,
      region: true,
      postalCode: true,
      country: true,
      taxNumber: true,
      password: true,
      confirmPassword: true,
    })
    if (Object.keys(addErrors).length > 0) return

    setAdding(true)
    try {
      const res = await fetch(apiUrl('/api/admin/sellers'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: addValues.name.trim(),
          email: addValues.email.trim(),
          phone: addValues.phone.trim(),
          registrationNumber: addValues.registrationNumber.trim(),
          storeType: addValues.storeType.trim(),
          onlineStore: addValues.onlineStore.trim(),
          contactName: addValues.contactName.trim(),
          website: addValues.website.trim() || undefined,
          addressLine1: addValues.addressLine1.trim(),
          city: addValues.city.trim(),
          region: addValues.region.trim(),
          postalCode: addValues.postalCode.trim(),
          country: addValues.country.trim(),
          taxNumber: addValues.taxNumber.trim(),
          password: addValues.password,
          confirmPassword: addValues.confirmPassword,
        }),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; seller?: SellerRow }
        | null

      if (!res.ok) {
        setAddError(data?.message || 'Create failed.')
        return
      }

      const created = data?.seller
      if (!created) return

      setSellers((prev) => [created, ...prev])
      setTotalSellers((prev) => (typeof prev === 'number' ? prev + 1 : prev))
      setAddOpen(false)
      setAddTouched({})
      setAddValues(emptyAddValues)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="admin-users">
      <div className="admin-users__topActions">
        <button
          type="button"
          className="admin-users__addBtn"
          onClick={() => {
            if (loading || adding || deletingId || updatingId) return
            setAddError(null)
            setAddTouched({})
            setUpdateOpen(false)
            setUpdateValues(null)
            setUpdateError(null)
            setUpdateTouched({})
            setAddOpen(true)
          }}
          disabled={loading || adding || Boolean(deletingId) || Boolean(updatingId)}
        >
          Add new seller
        </button>
      </div>
      {error ? (
        <p className="admin-users__banner admin-users__banner--error" role="alert">
          {error}
        </p>
      ) : null}

      {totalSellers != null && !loading ? (
        <div className="admin-consultations__stats">
          <div className="admin-consultations__stat admin-consultations__stat--blue">
            <span className="admin-consultations__statLabel">Total sellers</span>
            <span className="admin-consultations__statValue">{totalSellers}</span>
          </div>
        </div>
      ) : null}

      <div className="admin-consultations__filters" style={{ marginTop: '1rem' }}>
        <label className="admin-consultations__filter admin-consultations__filter--grow">
          <span>Search</span>
          <input
            type="search"
            value={searchF}
            onChange={(e) => setSearchF(e.target.value)}
            placeholder="Name, email, phone, reg / ID…"
          />
        </label>
      </div>

      {loading ? (
        <p className="admin-users__muted">Loading sellers…</p>
      ) : filteredSellers.length === 0 ? (
        <p className="admin-users__muted">{sellers.length === 0 ? 'No registered sellers yet.' : 'No sellers match your search.'}</p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Registered</th>
                <th>Reg / ID</th>
                <th>Store type</th>
                <th>Online store</th>
                <th>Contact</th>
                <th>Website</th>
                <th>Address</th>
                <th>Tax number</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredSellers.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.email}</td>
                  <td>{s.phone}</td>
                  <td>{formatDate(s.createdAt)}</td>
                  <td>{s.registrationNumber || '—'}</td>
                  <td>{s.storeType || '—'}</td>
                  <td>{s.onlineStore || '—'}</td>
                  <td>{s.contactName || '—'}</td>
                  <td>{s.website || '—'}</td>
                  <td>
                    {s.addressLine1 || '—'}, {s.city || '—'}, {s.region || '—'} {s.postalCode || ''}
                    ({s.country || ''})
                  </td>
                  <td>{s.taxNumber || '—'}</td>
                  <td className="admin-users__cellActions">
                    <div className="admin-users__cellActionsWrap">
                      <button
                        type="button"
                        className="admin-users__edit"
                        disabled={Boolean(deletingId)}
                        onClick={() => openUpdate(s)}
                      >
                        Update
                      </button>
                      <button
                        type="button"
                        className="admin-users__delete"
                        disabled={deletingId === s.id}
                        onClick={() => void removeSeller(s.id)}
                      >
                        {deletingId === s.id ? 'Removing…' : 'Remove'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {updateOpen && updateValues ? (
        <div className="modalOverlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h2 className="modal__title">Update seller</h2>

            <form className="modal__form" onSubmit={saveUpdate} noValidate>
              {updateError ? (
                <p className="auth__formError" role="alert">
                  {updateError}
                </p>
              ) : null}

              <div className="sellerSection" style={{ marginTop: 0 }}>
                <h2 className="sellerSection__title">Business & registration</h2>
                <div className="sellerGrid2">
                  <div className="field">
                    <label className="field__label" htmlFor="u-name">
                      Business name
                    </label>
                    <input
                      id="u-name"
                      className="field__input"
                      type="text"
                      autoComplete="organization"
                      value={updateValues.name}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, name: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) => (v ? { ...v, name: ev.target.value } : v))
                      }
                      aria-invalid={Boolean(updateTouched.name && updateErrors.name)}
                      aria-describedby={updateTouched.name && updateErrors.name ? 'u-name-err' : undefined}
                      required
                    />
                    {updateTouched.name && updateErrors.name ? (
                      <p className="field__error" id="u-name-err" role="alert">
                        {updateErrors.name}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-reg">
                      Registration / ID
                    </label>
                    <input
                      id="u-reg"
                      className="field__input"
                      type="text"
                      value={updateValues.registrationNumber}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, registrationNumber: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, registrationNumber: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(
                        updateTouched.registrationNumber && updateErrors.registrationNumber,
                      )}
                      aria-describedby={
                        updateTouched.registrationNumber && updateErrors.registrationNumber
                          ? 'u-reg-err'
                          : undefined
                      }
                      required
                    />
                    {updateTouched.registrationNumber && updateErrors.registrationNumber ? (
                      <p className="field__error" id="u-reg-err" role="alert">
                        {updateErrors.registrationNumber}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="u-storeType">
                      Store type
                    </label>
                    <select
                      id="u-storeType"
                      className="field__input"
                      value={updateValues.storeType}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, storeType: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, storeType: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.storeType && updateErrors.storeType)}
                      aria-describedby={
                        updateTouched.storeType && updateErrors.storeType ? 'u-storeType-err' : undefined
                      }
                      required
                    >
                      <option value="">Select…</option>
                      <option value="Online Store">Online Store</option>
                      <option value="Offline Store">Offline Store</option>
                      <option value="Online + Offline">Online + Offline</option>
                    </select>
                    {updateTouched.storeType && updateErrors.storeType ? (
                      <p className="field__error" id="u-storeType-err" role="alert">
                        {updateErrors.storeType}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-onlineStore">
                      Online store name
                    </label>
                    <input
                      id="u-onlineStore"
                      className="field__input"
                      type="text"
                      value={updateValues.onlineStore}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, onlineStore: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, onlineStore: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.onlineStore && updateErrors.onlineStore)}
                      aria-describedby={
                        updateTouched.onlineStore && updateErrors.onlineStore
                          ? 'u-onlineStore-err'
                          : undefined
                      }
                      required
                    />
                    {updateTouched.onlineStore && updateErrors.onlineStore ? (
                      <p className="field__error" id="u-onlineStore-err" role="alert">
                        {updateErrors.onlineStore}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="sellerSection">
                <h2 className="sellerSection__title">Contact & address</h2>
                <div className="sellerGrid2">
                  <div className="field">
                    <label className="field__label" htmlFor="u-contactName">
                      Contact person
                    </label>
                    <input
                      id="u-contactName"
                      className="field__input"
                      type="text"
                      autoComplete="name"
                      value={updateValues.contactName}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, contactName: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, contactName: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.contactName && updateErrors.contactName)}
                      aria-describedby={
                        updateTouched.contactName && updateErrors.contactName
                          ? 'u-contactName-err'
                          : undefined
                      }
                      required
                    />
                    {updateTouched.contactName && updateErrors.contactName ? (
                      <p className="field__error" id="u-contactName-err" role="alert">
                        {updateErrors.contactName}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-phone">
                      Phone number
                    </label>
                    <input
                      id="u-phone"
                      className="field__input"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="07X XXX XXXX"
                      value={updateValues.phone}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, phone: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) => (v ? { ...v, phone: ev.target.value } : v))
                      }
                      aria-invalid={Boolean(updateTouched.phone && updateErrors.phone)}
                      aria-describedby={updateTouched.phone && updateErrors.phone ? 'u-phone-err' : undefined}
                      required
                    />
                    {updateTouched.phone && updateErrors.phone ? (
                      <p className="field__error" id="u-phone-err" role="alert">
                        {updateErrors.phone}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="u-email">
                      Contact email
                    </label>
                    <input
                      id="u-email"
                      className="field__input"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={updateValues.email}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, email: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, email: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.email && updateErrors.email)}
                      aria-describedby={updateTouched.email && updateErrors.email ? 'u-email-err' : undefined}
                      required
                    />
                    {updateTouched.email && updateErrors.email ? (
                      <p className="field__error" id="u-email-err" role="alert">
                        {updateErrors.email}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-website">
                      Website (optional)
                    </label>
                    <input
                      id="u-website"
                      className="field__input"
                      type="text"
                      value={updateValues.website}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, website: ev.target.value } : v,
                        )
                      }
                    />
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="u-addressLine1">
                      Address line
                    </label>
                    <input
                      id="u-addressLine1"
                      className="field__input"
                      type="text"
                      autoComplete="street-address"
                      value={updateValues.addressLine1}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, addressLine1: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, addressLine1: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.addressLine1 && updateErrors.addressLine1)}
                      aria-describedby={
                        updateTouched.addressLine1 && updateErrors.addressLine1
                          ? 'u-addressLine1-err'
                          : undefined
                      }
                      required
                    />
                    {updateTouched.addressLine1 && updateErrors.addressLine1 ? (
                      <p className="field__error" id="u-addressLine1-err" role="alert">
                        {updateErrors.addressLine1}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-city">
                      City
                    </label>
                    <input
                      id="u-city"
                      className="field__input"
                      type="text"
                      autoComplete="address-level2"
                      value={updateValues.city}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, city: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) => (v ? { ...v, city: ev.target.value } : v))
                      }
                      aria-invalid={Boolean(updateTouched.city && updateErrors.city)}
                      aria-describedby={updateTouched.city && updateErrors.city ? 'u-city-err' : undefined}
                      required
                    />
                    {updateTouched.city && updateErrors.city ? (
                      <p className="field__error" id="u-city-err" role="alert">
                        {updateErrors.city}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="u-region">
                      Region / District
                    </label>
                    <input
                      id="u-region"
                      className="field__input"
                      type="text"
                      value={updateValues.region}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, region: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, region: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.region && updateErrors.region)}
                      aria-describedby={
                        updateTouched.region && updateErrors.region ? 'u-region-err' : undefined
                      }
                      required
                    />
                    {updateTouched.region && updateErrors.region ? (
                      <p className="field__error" id="u-region-err" role="alert">
                        {updateErrors.region}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-postalCode">
                      Postal code
                    </label>
                    <input
                      id="u-postalCode"
                      className="field__input"
                      type="text"
                      autoComplete="postal-code"
                      value={updateValues.postalCode}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, postalCode: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, postalCode: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.postalCode && updateErrors.postalCode)}
                      aria-describedby={
                        updateTouched.postalCode && updateErrors.postalCode
                          ? 'u-postalCode-err'
                          : undefined
                      }
                      required
                    />
                    {updateTouched.postalCode && updateErrors.postalCode ? (
                      <p className="field__error" id="u-postalCode-err" role="alert">
                        {updateErrors.postalCode}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="u-country">
                      Country
                    </label>
                    <input
                      id="u-country"
                      className="field__input"
                      type="text"
                      autoComplete="country-name"
                      value={updateValues.country}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, country: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, country: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.country && updateErrors.country)}
                      aria-describedby={
                        updateTouched.country && updateErrors.country ? 'u-country-err' : undefined
                      }
                      required
                    />
                    {updateTouched.country && updateErrors.country ? (
                      <p className="field__error" id="u-country-err" role="alert">
                        {updateErrors.country}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="u-taxNumber">
                      Tax number
                    </label>
                    <input
                      id="u-taxNumber"
                      className="field__input"
                      type="text"
                      value={updateValues.taxNumber}
                      onBlur={() => setUpdateTouched((t) => ({ ...t, taxNumber: true }))}
                      onChange={(ev) =>
                        setUpdateValues((v) =>
                          v ? { ...v, taxNumber: ev.target.value } : v,
                        )
                      }
                      aria-invalid={Boolean(updateTouched.taxNumber && updateErrors.taxNumber)}
                      aria-describedby={
                        updateTouched.taxNumber && updateErrors.taxNumber ? 'u-taxNumber-err' : undefined
                      }
                      required
                    />
                    {updateTouched.taxNumber && updateErrors.taxNumber ? (
                      <p className="field__error" id="u-taxNumber-err" role="alert">
                        {updateErrors.taxNumber}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost modal__btnGhost"
                  onClick={closeUpdate}
                >
                  Cancel
                </button>
                <button
                  className="modal__btnPrimary"
                  type="submit"
                  disabled={!canUpdateSubmit}
                >
                  {updatingId === updateValues.id ? 'Updating…' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {addOpen ? (
        <div className="modalOverlay" role="dialog" aria-modal="true">
          <div className="modal">
            <h2 className="modal__title">Add new seller</h2>

            <form
              className="modal__form"
              onSubmit={(ev) => void submitAddSeller(ev)}
              noValidate
            >
              {addError ? (
                <p className="auth__formError" role="alert">
                  {addError}
                </p>
              ) : null}

              <div className="sellerSection" style={{ marginTop: 0 }}>
                <h2 className="sellerSection__title">Business & registration</h2>
                <div className="sellerGrid2">
                  <div className="field">
                    <label className="field__label" htmlFor="add-name">
                      Business name
                    </label>
                    <input
                      id="add-name"
                      className="field__input"
                      type="text"
                      autoComplete="organization"
                      value={addValues.name}
                      onBlur={() => setAddTouched((t) => ({ ...t, name: true }))}
                      onChange={(ev) => setAddValues((v) => ({ ...v, name: ev.target.value }))}
                      aria-invalid={Boolean(addTouched.name && addErrors.name)}
                      aria-describedby={addTouched.name && addErrors.name ? 'add-name-err' : undefined}
                      required
                    />
                    {addTouched.name && addErrors.name ? (
                      <p className="field__error" id="add-name-err" role="alert">
                        {addErrors.name}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-reg">
                      Registration / ID
                    </label>
                    <input
                      id="add-reg"
                      className="field__input"
                      type="text"
                      value={addValues.registrationNumber}
                      onBlur={() => setAddTouched((t) => ({ ...t, registrationNumber: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, registrationNumber: ev.target.value }))
                      }
                      aria-invalid={Boolean(
                        addTouched.registrationNumber && addErrors.registrationNumber,
                      )}
                      aria-describedby={
                        addTouched.registrationNumber && addErrors.registrationNumber
                          ? 'add-reg-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.registrationNumber && addErrors.registrationNumber ? (
                      <p className="field__error" id="add-reg-err" role="alert">
                        {addErrors.registrationNumber}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="add-storeType">
                      Store type
                    </label>
                    <select
                      id="add-storeType"
                      className="field__input"
                      value={addValues.storeType}
                      onBlur={() => setAddTouched((t) => ({ ...t, storeType: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, storeType: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.storeType && addErrors.storeType)}
                      aria-describedby={
                        addTouched.storeType && addErrors.storeType ? 'add-storeType-err' : undefined
                      }
                      required
                    >
                      <option value="">Select…</option>
                      <option value="Online Store">Online Store</option>
                      <option value="Offline Store">Offline Store</option>
                      <option value="Online + Offline">Online + Offline</option>
                    </select>
                    {addTouched.storeType && addErrors.storeType ? (
                      <p className="field__error" id="add-storeType-err" role="alert">
                        {addErrors.storeType}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-onlineStore">
                      Online store name
                    </label>
                    <input
                      id="add-onlineStore"
                      className="field__input"
                      type="text"
                      value={addValues.onlineStore}
                      onBlur={() => setAddTouched((t) => ({ ...t, onlineStore: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, onlineStore: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.onlineStore && addErrors.onlineStore)}
                      aria-describedby={
                        addTouched.onlineStore && addErrors.onlineStore
                          ? 'add-onlineStore-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.onlineStore && addErrors.onlineStore ? (
                      <p className="field__error" id="add-onlineStore-err" role="alert">
                        {addErrors.onlineStore}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="sellerSection">
                <h2 className="sellerSection__title">Contact & address</h2>
                <div className="sellerGrid2">
                  <div className="field">
                    <label className="field__label" htmlFor="add-contactName">
                      Contact person
                    </label>
                    <input
                      id="add-contactName"
                      className="field__input"
                      type="text"
                      autoComplete="name"
                      value={addValues.contactName}
                      onBlur={() => setAddTouched((t) => ({ ...t, contactName: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, contactName: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.contactName && addErrors.contactName)}
                      aria-describedby={
                        addTouched.contactName && addErrors.contactName
                          ? 'add-contactName-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.contactName && addErrors.contactName ? (
                      <p className="field__error" id="add-contactName-err" role="alert">
                        {addErrors.contactName}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-phone">
                      Phone number
                    </label>
                    <input
                      id="add-phone"
                      className="field__input"
                      type="tel"
                      autoComplete="tel"
                      inputMode="tel"
                      placeholder="07X XXX XXXX"
                      value={addValues.phone}
                      onBlur={() => setAddTouched((t) => ({ ...t, phone: true }))}
                      onChange={(ev) => setAddValues((v) => ({ ...v, phone: ev.target.value }))}
                      aria-invalid={Boolean(addTouched.phone && addErrors.phone)}
                      aria-describedby={addTouched.phone && addErrors.phone ? 'add-phone-err' : undefined}
                      required
                    />
                    {addTouched.phone && addErrors.phone ? (
                      <p className="field__error" id="add-phone-err" role="alert">
                        {addErrors.phone}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="add-email">
                      Contact email
                    </label>
                    <input
                      id="add-email"
                      className="field__input"
                      type="email"
                      autoComplete="email"
                      inputMode="email"
                      value={addValues.email}
                      onBlur={() => setAddTouched((t) => ({ ...t, email: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, email: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.email && addErrors.email)}
                      aria-describedby={addTouched.email && addErrors.email ? 'add-email-err' : undefined}
                      required
                    />
                    {addTouched.email && addErrors.email ? (
                      <p className="field__error" id="add-email-err" role="alert">
                        {addErrors.email}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-website">
                      Website (optional)
                    </label>
                    <input
                      id="add-website"
                      className="field__input"
                      type="text"
                      value={addValues.website}
                      onBlur={() => setAddTouched((t) => ({ ...t, website: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, website: ev.target.value }))
                      }
                    />
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="add-addressLine1">
                      Address line
                    </label>
                    <input
                      id="add-addressLine1"
                      className="field__input"
                      type="text"
                      autoComplete="street-address"
                      value={addValues.addressLine1}
                      onBlur={() => setAddTouched((t) => ({ ...t, addressLine1: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, addressLine1: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.addressLine1 && addErrors.addressLine1)}
                      aria-describedby={
                        addTouched.addressLine1 && addErrors.addressLine1
                          ? 'add-addressLine1-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.addressLine1 && addErrors.addressLine1 ? (
                      <p className="field__error" id="add-addressLine1-err" role="alert">
                        {addErrors.addressLine1}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-city">
                      City
                    </label>
                    <input
                      id="add-city"
                      className="field__input"
                      type="text"
                      autoComplete="address-level2"
                      value={addValues.city}
                      onBlur={() => setAddTouched((t) => ({ ...t, city: true }))}
                      onChange={(ev) => setAddValues((v) => ({ ...v, city: ev.target.value }))}
                      aria-invalid={Boolean(addTouched.city && addErrors.city)}
                      aria-describedby={addTouched.city && addErrors.city ? 'add-city-err' : undefined}
                      required
                    />
                    {addTouched.city && addErrors.city ? (
                      <p className="field__error" id="add-city-err" role="alert">
                        {addErrors.city}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="add-region">
                      Region / District
                    </label>
                    <input
                      id="add-region"
                      className="field__input"
                      type="text"
                      value={addValues.region}
                      onBlur={() => setAddTouched((t) => ({ ...t, region: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, region: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.region && addErrors.region)}
                      aria-describedby={
                        addTouched.region && addErrors.region ? 'add-region-err' : undefined
                      }
                      required
                    />
                    {addTouched.region && addErrors.region ? (
                      <p className="field__error" id="add-region-err" role="alert">
                        {addErrors.region}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-postalCode">
                      Postal code
                    </label>
                    <input
                      id="add-postalCode"
                      className="field__input"
                      type="text"
                      autoComplete="postal-code"
                      value={addValues.postalCode}
                      onBlur={() => setAddTouched((t) => ({ ...t, postalCode: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, postalCode: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.postalCode && addErrors.postalCode)}
                      aria-describedby={
                        addTouched.postalCode && addErrors.postalCode
                          ? 'add-postalCode-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.postalCode && addErrors.postalCode ? (
                      <p className="field__error" id="add-postalCode-err" role="alert">
                        {addErrors.postalCode}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="sellerGrid2" style={{ marginTop: '0.25rem' }}>
                  <div className="field">
                    <label className="field__label" htmlFor="add-country">
                      Country
                    </label>
                    <input
                      id="add-country"
                      className="field__input"
                      type="text"
                      autoComplete="country-name"
                      value={addValues.country}
                      onBlur={() => setAddTouched((t) => ({ ...t, country: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, country: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.country && addErrors.country)}
                      aria-describedby={
                        addTouched.country && addErrors.country ? 'add-country-err' : undefined
                      }
                      required
                    />
                    {addTouched.country && addErrors.country ? (
                      <p className="field__error" id="add-country-err" role="alert">
                        {addErrors.country}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-taxNumber">
                      Tax number
                    </label>
                    <input
                      id="add-taxNumber"
                      className="field__input"
                      type="text"
                      value={addValues.taxNumber}
                      onBlur={() => setAddTouched((t) => ({ ...t, taxNumber: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, taxNumber: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.taxNumber && addErrors.taxNumber)}
                      aria-describedby={
                        addTouched.taxNumber && addErrors.taxNumber ? 'add-taxNumber-err' : undefined
                      }
                      required
                    />
                    {addTouched.taxNumber && addErrors.taxNumber ? (
                      <p className="field__error" id="add-taxNumber-err" role="alert">
                        {addErrors.taxNumber}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="sellerSection">
                <h2 className="sellerSection__title">Login details</h2>
                <div className="sellerGrid2">
                  <div className="field">
                    <label className="field__label" htmlFor="add-password">
                      Password
                    </label>
                    <input
                      id="add-password"
                      className="field__input"
                      type="password"
                      autoComplete="new-password"
                      value={addValues.password}
                      onBlur={() => setAddTouched((t) => ({ ...t, password: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, password: ev.target.value }))
                      }
                      aria-invalid={Boolean(addTouched.password && addErrors.password)}
                      aria-describedby={
                        addTouched.password && addErrors.password ? 'add-password-err' : undefined
                      }
                      required
                    />
                    {addTouched.password && addErrors.password ? (
                      <p className="field__error" id="add-password-err" role="alert">
                        {addErrors.password}
                      </p>
                    ) : null}
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="add-confirmPassword">
                      Confirm password
                    </label>
                    <input
                      id="add-confirmPassword"
                      className="field__input"
                      type="password"
                      autoComplete="new-password"
                      value={addValues.confirmPassword}
                      onBlur={() => setAddTouched((t) => ({ ...t, confirmPassword: true }))}
                      onChange={(ev) =>
                        setAddValues((v) => ({ ...v, confirmPassword: ev.target.value }))
                      }
                      aria-invalid={Boolean(
                        addTouched.confirmPassword && addErrors.confirmPassword,
                      )}
                      aria-describedby={
                        addTouched.confirmPassword && addErrors.confirmPassword
                          ? 'add-confirmPassword-err'
                          : undefined
                      }
                      required
                    />
                    {addTouched.confirmPassword && addErrors.confirmPassword ? (
                      <p className="field__error" id="add-confirmPassword-err" role="alert">
                        {addErrors.confirmPassword}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="modal__actions">
                <button
                  type="button"
                  className="btn btn--ghost modal__btnGhost"
                  onClick={() => {
                    if (adding) return
                    setAddOpen(false)
                    setAddError(null)
                    setAddTouched({})
                  }}
                >
                  Cancel
                </button>
                <button className="modal__btnPrimary" type="submit" disabled={!canAddSubmit}>
                  {adding ? 'Creating…' : 'Create seller'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}

