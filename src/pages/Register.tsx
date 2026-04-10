import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { apiUrl } from '../apiBase'
import {
  registrationFieldErrors,
  type RegistrationFormValues,
} from '../utils/registrationFieldErrors'

export default function Register() {
  const [values, setValues] = useState<RegistrationFormValues>({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [touched, setTouched] = useState<
    Partial<Record<keyof RegistrationFormValues, boolean>>
  >({})
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const navigate = useNavigate()

  const errors = useMemo(() => registrationFieldErrors(values), [
    values.name,
    values.email,
    values.phone,
    values.password,
    values.confirmPassword,
  ])

  const canSubmit = Object.keys(errors).length === 0 && !submitting

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault()
    setFormError(null)
    setTouched({
      name: true,
      email: true,
      phone: true,
      password: true,
      confirmPassword: true,
    })
    if (!canSubmit) return
    setSubmitting(true)
    try {
      const res = await fetch(apiUrl('/api/auth/register'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(values),
      })

      const data = (await res.json().catch(() => null)) as
        | { message?: string }
        | null

      if (!res.ok) {
        setFormError(data?.message || 'Registration failed.')
        return
      }

      navigate('/')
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
          <h1 className="auth__title">Create your GoviSmart account</h1>
          <p className="auth__subtitle">
            Register to access recommendations, products, and services.
          </p>
        </div>

        <form className="form" onSubmit={onSubmit} noValidate>
          {formError ? (
            <p className="auth__formError" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="field">
            <label className="field__label" htmlFor="name">
              Name
            </label>
            <input
              id="name"
              className="field__input"
              type="text"
              autoComplete="name"
              placeholder="Your name"
              value={values.name}
              onBlur={() => setTouched((t) => ({ ...t, name: true }))}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
              aria-invalid={Boolean(touched.name && errors.name)}
              aria-describedby={touched.name && errors.name ? 'name-err' : undefined}
              required
            />
            {touched.name && errors.name ? (
              <p className="field__error" id="name-err" role="alert">
                {errors.name}
              </p>
            ) : null}
          </div>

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
            <label className="field__label" htmlFor="phone">
              Phone number
            </label>
            <input
              id="phone"
              className="field__input"
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              placeholder="07X XXX XXXX"
              value={values.phone}
              onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
              onChange={(e) =>
                setValues((v) => ({ ...v, phone: e.target.value }))
              }
              aria-invalid={Boolean(touched.phone && errors.phone)}
              aria-describedby={touched.phone && errors.phone ? 'phone-err' : undefined}
              required
            />
            {touched.phone && errors.phone ? (
              <p className="field__error" id="phone-err" role="alert">
                {errors.phone}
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
              autoComplete="new-password"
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

          <div className="field">
            <label className="field__label" htmlFor="confirmPassword">
              Confirm password
            </label>
            <input
              id="confirmPassword"
              className="field__input"
              type="password"
              autoComplete="new-password"
              placeholder="••••••••"
              value={values.confirmPassword}
              onBlur={() => setTouched((t) => ({ ...t, confirmPassword: true }))}
              onChange={(e) =>
                setValues((v) => ({ ...v, confirmPassword: e.target.value }))
              }
              aria-invalid={Boolean(touched.confirmPassword && errors.confirmPassword)}
              aria-describedby={
                touched.confirmPassword && errors.confirmPassword
                  ? 'confirmPassword-err'
                  : undefined
              }
              required
            />
            {touched.confirmPassword && errors.confirmPassword ? (
              <p className="field__error" id="confirmPassword-err" role="alert">
                {errors.confirmPassword}
              </p>
            ) : null}
          </div>

          <button className="auth__submit" type="submit" disabled={!canSubmit}>
            {submitting ? 'Creating account…' : 'Register'}
          </button>
        </form>

        <p className="auth__foot">
          Already have an account? <Link to="/login">Log in</Link>
        </p>
      </div>
    </div>
  )
}

