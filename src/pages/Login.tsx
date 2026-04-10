import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { apiUrl } from '../apiBase'

type LoginValues = {
  email: string
  password: string
}

function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

export default function Login() {
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' })
  const [touched, setTouched] = useState<{ [K in keyof LoginValues]?: boolean }>(
    {},
  )
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const navigate = useNavigate()

  const errors = useMemo(() => {
    const next: Partial<Record<keyof LoginValues, string>> = {}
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
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(values),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string; role?: string }
        | null

      if (!res.ok) {
        setFormError(data?.message || 'Login failed. Please try again.')
        return
      }

      if (data && 'role' in data && data.role === 'admin') {
        navigate('/admin/users', { replace: true })
      } else {
        navigate('/', { replace: true })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth">
      <div className="auth__card">
        <div className="auth__head">
          <img
            src="/logo.png"
            alt="GoviSmart"
            className="auth__logo"
            width={220}
            height={72}
          />
          <h1 className="auth__title">Log in to GoviSmart</h1>
          <p className="auth__subtitle">
            Use your email and password to access your account.
          </p>
        </div>

        <form className="form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="auth__formError" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="field">
            <label className="field__label" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="field__input"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="you@example.com"
              value={values.email}
              onBlur={() => setTouched((t) => ({ ...t, email: true }))}
              onChange={(e) =>
                setValues((v) => ({ ...v, email: e.target.value }))
              }
              aria-invalid={Boolean(touched.email && errors.email)}
              aria-describedby={touched.email && errors.email ? 'email-err' : undefined}
              required
            />
            {touched.email && errors.email ? (
              <p className="field__error" id="email-err" role="alert">
                {errors.email}
              </p>
            ) : null}
          </div>

          <div className="field">
            <label className="field__label" htmlFor="password">
              Password
            </label>
            <input
              id="password"
              className="field__input"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              value={values.password}
              onBlur={() => setTouched((t) => ({ ...t, password: true }))}
              onChange={(e) =>
                setValues((v) => ({ ...v, password: e.target.value }))
              }
              aria-invalid={Boolean(touched.password && errors.password)}
              aria-describedby={
                touched.password && errors.password ? 'password-err' : undefined
              }
              required
            />
            {touched.password && errors.password ? (
              <p className="field__error" id="password-err" role="alert">
                {errors.password}
              </p>
            ) : null}
          </div>

          <button className="auth__submit" type="submit" disabled={!canSubmit}>
            {submitting ? 'Signing in…' : 'Log in'}
          </button>
        </form>

        <p className="auth__foot">
          Don’t have an account? <Link to="/register">Create one</Link>
        </p>
      </div>
    </div>
  )
}

