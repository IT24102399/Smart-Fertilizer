import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'

type Values = { email: string; password: string }

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export default function AdminLogin() {
  const [values, setValues] = useState<Values>({
    email: 'admin@govismart.lk',
    password: '',
  })
  const [touched, setTouched] = useState<Partial<Record<keyof Values, boolean>>>({})
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const navigate = useNavigate()

  const errors = useMemo(() => {
    const next: Partial<Record<keyof Values, string>> = {}
    if (!values.email.trim()) next.email = 'Email is required.'
    else if (!isValidEmail(values.email)) next.email = 'Enter a valid email.'
    if (!values.password) next.password = 'Password is required.'
    return next
  }, [values.email, values.password])

  const canSubmit = Object.keys(errors).length === 0 && !submitting

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setTouched({ email: true, password: true })
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const res = await fetch(apiUrl('/api/admin/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(values),
      })
      const data = (await res.json().catch(() => null)) as { message?: string } | null
      if (!res.ok) {
        setFormError(data?.message || 'Sign-in failed.')
        return
      }
      navigate('/admin/users', { replace: true })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth auth--fullscreen">
      <div className="auth__card">
        <div className="auth__head">
          <img
            src="/logo.png"
            alt=""
            className="auth__logo"
            width={220}
            height={72}
          />
          <h1 className="auth__title">GoviSmart admin</h1>
          <p className="auth__subtitle">
            Sign in with the administrator account. Default email is pre-filled;
            use the password configured on the server.
          </p>
        </div>

        <form className="form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="auth__formError" role="alert">
              {formError}
            </p>
          ) : null}

          <div className="field">
            <label className="field__label" htmlFor="admin-email">
              Email
            </label>
            <input
              id="admin-email"
              className="field__input"
              type="email"
              autoComplete="username"
              value={values.email}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              onChange={(e) => setValues((v) => ({ ...v, email: e.target.value }))}
              aria-invalid={Boolean(touched.email && errors.email)}
              required
            />
            {touched.email && errors.email ? (
              <p className="field__error" role="alert">
                {errors.email}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="admin-password">
              Password
            </label>
            <input
              id="admin-password"
              className="field__input"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={values.password}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              onChange={(e) => setValues((v) => ({ ...v, password: e.target.value }))}
              aria-invalid={Boolean(touched.password && errors.password)}
              required
            />
            {touched.password && errors.password ? (
              <p className="field__error" role="alert">
                {errors.password}
              </p>
            ) : null}
          </div>

          <button className="auth__submit" type="submit" disabled={!canSubmit}>
            {submitting ? 'Signing in…' : 'Sign in to admin'}
          </button>
        </form>

        <p className="auth__foot">
          <Link to="/">Back to site</Link>
        </p>
      </div>
    </div>
  )
}
