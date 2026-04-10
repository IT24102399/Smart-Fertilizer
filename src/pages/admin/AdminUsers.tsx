import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'

import { apiUrl } from '../../apiBase'
import {
  registrationFieldErrors,
  userProfileFieldErrors,
  type RegistrationFormValues,
  type UserProfileFields,
} from '../../utils/registrationFieldErrors'

type UserRow = {
  id: string
  name: string
  email: string
  phone: string
  createdAt?: string
}

export default function AdminUsers() {
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [totalUsers, setTotalUsers] = useState<number | null>(null)
  const [searchF, setSearchF] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const [addOpen, setAddOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  const [addValues, setAddValues] = useState<RegistrationFormValues>({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [addTouched, setAddTouched] = useState<
    Partial<Record<keyof RegistrationFormValues, boolean>>
  >({})

  const [updateOpen, setUpdateOpen] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [updateError, setUpdateError] = useState<string | null>(null)
  const [updateValues, setUpdateValues] = useState<
    (UserProfileFields & { id: string }) | null
  >(null)
  const [updateTouched, setUpdateTouched] = useState<
    Partial<Record<keyof UserProfileFields, boolean>>
  >({})

  const load = useCallback(async () => {
    setError(null)
    setLoading(true)
    try {
      const res = await fetch(apiUrl('/api/admin/users'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { users?: UserRow[]; message?: string }
        | null
      if (!res.ok) {
        setError(data?.message || 'Could not load users.')
        setUsers([])
        return
      }
      setUsers(data?.users ?? [])

      const statsRes = await fetch(apiUrl('/api/admin/users-stats'), { credentials: 'include' })
      const stats = (await statsRes.json().catch(() => null)) as { totalUsers?: number } | null
      setTotalUsers(statsRes.ok && typeof stats?.totalUsers === 'number' ? stats.totalUsers : null)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const filteredUsers = useMemo(() => {
    const q = searchF.trim().toLowerCase()
    if (!q) return users
    return users.filter((u) => {
      const hay = `${u.name} ${u.email} ${u.phone}`.toLowerCase()
      return hay.includes(q)
    })
  }, [users, searchF])

  const addErrors = useMemo(() => registrationFieldErrors(addValues), [
    addValues.name,
    addValues.email,
    addValues.phone,
    addValues.password,
    addValues.confirmPassword,
  ])
  const canAddSubmit = Object.keys(addErrors).length === 0 && !adding

  const updateErrors = useMemo(() => {
    if (!updateValues) return {} as Partial<Record<keyof UserProfileFields, string>>
    return userProfileFieldErrors({
      name: updateValues.name,
      email: updateValues.email,
      phone: updateValues.phone,
    })
  }, [updateValues?.name, updateValues?.email, updateValues?.phone, updateValues?.id])

  const canUpdateSubmit =
    Boolean(updateValues) &&
    Object.keys(updateErrors).length === 0 &&
    (!updateValues || updatingId !== updateValues.id)

  async function submitAddUser(e: FormEvent) {
    e.preventDefault()
    setAddError(null)
    setAddTouched({
      name: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
    })
    if (Object.keys(addErrors).length > 0) return

    setAdding(true)
    try {
      const res = await fetch(apiUrl('/api/admin/users'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: addValues.name.trim(),
          email: addValues.email.trim(),
          phone: addValues.phone.trim(),
          password: addValues.password,
          confirmPassword: addValues.confirmPassword,
        }),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; user?: UserRow }
        | null

      if (!res.ok) {
        setAddError(data?.message || 'Create failed.')
        return
      }

      const created = data?.user
      if (!created) return

      setUsers((prev) => [created, ...prev])
      setTotalUsers((prev) => (typeof prev === 'number' ? prev + 1 : prev))
      setAddOpen(false)
      setAddTouched({})
      setAddValues({
        name: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
      })
    } finally {
      setAdding(false)
    }
  }

  async function removeUser(id: string) {
    if (!confirm('Remove this user from the database? This cannot be undone.')) return
    setDeletingId(id)
    setError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${id}`), {
        method: 'DELETE',
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setError(data?.message || 'Delete failed.')
        return
      }
      setUsers((prev) => prev.filter((u) => u.id !== id))
      setTotalUsers((prev) => (typeof prev === 'number' ? Math.max(0, prev - 1) : prev))
    } finally {
      setDeletingId(null)
    }
  }

  function openUpdate(user: UserRow) {
    setUpdateError(null)
    setUpdatingId(null)
    setUpdateTouched({})
    setUpdateValues({ id: user.id, name: user.name, email: user.email, phone: user.phone })
    setUpdateOpen(true)
  }

  function closeUpdate() {
    if (updatingId) return
    setUpdateOpen(false)
    setUpdateValues(null)
    setUpdateError(null)
    setUpdateTouched({})
  }

  async function saveUpdate(e: FormEvent) {
    e.preventDefault()
    if (!updateValues) return
    const { id, name, email, phone } = updateValues

    setUpdateTouched({ name: true, email: true, phone: true })
    if (Object.keys(updateErrors).length > 0) return

    setUpdatingId(id)
    setUpdateError(null)
    try {
      const res = await fetch(apiUrl(`/api/admin/users/${id}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
        }),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; user?: { name: string; email: string; phone: string } }
        | null

      if (!res.ok) {
        setUpdateError(data?.message || 'Update failed.')
        return
      }

      const updated = data?.user
      if (!updated) return

      setUsers((prev) =>
        prev.map((u) =>
          u.id === id
            ? { ...u, name: updated.name, email: updated.email, phone: updated.phone }
            : u,
        ),
      )
      setUpdateOpen(false)
      setUpdateValues(null)
      setUpdateTouched({})
    } finally {
      setUpdatingId(null)
    }
  }

  function formatDate(iso?: string) {
    if (!iso) return '—'
    try {
      return new Date(iso).toLocaleString()
    } catch {
      return iso
    }
  }

  return (
    <div className="admin-users">
      <div className="admin-users__topActions">
        <button
          type="button"
          className="admin-users__addBtn"
          onClick={() => {
            setAddError(null)
            setAddTouched({})
            setAddOpen(true)
            setUpdateOpen(false)
            setUpdateValues(null)
            setUpdateError(null)
            setUpdateTouched({})
          }}
          disabled={loading || Boolean(deletingId)}
        >
          Add new user
        </button>
      </div>

      {error ? (
        <p className="admin-users__banner admin-users__banner--error" role="alert">
          {error}
        </p>
      ) : null}

      {totalUsers != null && !loading ? (
        <div className="admin-consultations__stats">
          <div className="admin-consultations__stat admin-consultations__stat--amber">
            <span className="admin-consultations__statLabel">Total users</span>
            <span className="admin-consultations__statValue">{totalUsers}</span>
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
            placeholder="Name, email, phone…"
          />
        </label>
      </div>

      {loading ? (
        <p className="admin-users__muted">Loading users…</p>
      ) : filteredUsers.length === 0 ? (
        <p className="admin-users__muted">{users.length === 0 ? 'No registered users yet.' : 'No users match your search.'}</p>
      ) : (
        <div className="admin-users__tableWrap">
          <table className="admin-users__table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Registered</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id}>
                  <td>{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.phone}</td>
                  <td>{formatDate(u.createdAt)}</td>
                  <td className="admin-users__cellActions">
                    <div className="admin-users__cellActionsWrap">
                      <button
                        type="button"
                        className="admin-users__edit"
                        disabled={Boolean(deletingId)}
                        onClick={() => openUpdate(u)}
                      >
                        Update
                      </button>
                      <button
                        type="button"
                        className="admin-users__delete"
                        disabled={deletingId === u.id}
                        onClick={() => void removeUser(u.id)}
                      >
                        {deletingId === u.id ? 'Removing…' : 'Remove'}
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
            <h2 className="modal__title">Update user</h2>

            <form className="modal__form" onSubmit={saveUpdate} noValidate>
              {updateError ? (
                <p className="auth__formError" role="alert">
                  {updateError}
                </p>
              ) : null}

              <div className="field">
                <label className="field__label" htmlFor="u-name">
                  Name
                </label>
                <input
                  id="u-name"
                  className="field__input"
                  type="text"
                  autoComplete="name"
                  value={updateValues.name}
                  onBlur={() => setUpdateTouched((t) => ({ ...t, name: true }))}
                  onChange={(ev) =>
                    setUpdateValues((v) =>
                      v ? { ...v, name: ev.target.value } : v,
                    )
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
                <label className="field__label" htmlFor="u-email">
                  Email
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
                <label className="field__label" htmlFor="u-phone">
                  Phone
                </label>
                <input
                  id="u-phone"
                  className="field__input"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  value={updateValues.phone}
                  onBlur={() => setUpdateTouched((t) => ({ ...t, phone: true }))}
                  onChange={(ev) =>
                    setUpdateValues((v) =>
                      v ? { ...v, phone: ev.target.value } : v,
                    )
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

              <div className="modal__actions">
                <button type="button" className="btn btn--ghost modal__btnGhost" onClick={closeUpdate}>
                  Cancel
                </button>
                <button className="modal__btnPrimary" type="submit" disabled={!canUpdateSubmit}>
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
            <h2 className="modal__title">Add new user</h2>

            <form className="modal__form" onSubmit={(ev) => void submitAddUser(ev)} noValidate>
              {addError ? (
                <p className="auth__formError" role="alert">
                  {addError}
                </p>
              ) : null}

              <div className="field">
                <label className="field__label" htmlFor="add-name">
                  Name
                </label>
                <input
                  id="add-name"
                  className="field__input"
                  type="text"
                  autoComplete="name"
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
                <label className="field__label" htmlFor="add-email">
                  Email
                </label>
                <input
                  id="add-email"
                  className="field__input"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  value={addValues.email}
                  onBlur={() => setAddTouched((t) => ({ ...t, email: true }))}
                  onChange={(ev) => setAddValues((v) => ({ ...v, email: ev.target.value }))}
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
                <label className="field__label" htmlFor="add-phone">
                  Phone
                </label>
                <input
                  id="add-phone"
                  className="field__input"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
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
                  {adding ? 'Creating…' : 'Create user'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
