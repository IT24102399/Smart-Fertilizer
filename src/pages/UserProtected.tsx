import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { apiUrl } from '../apiBase'

export default function UserProtected({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'loading' | 'ok' | 'fail'>('loading')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await fetch(apiUrl('/api/auth/me'), { credentials: 'include' })
      if (cancelled) return
      setStatus(res.ok ? 'ok' : 'fail')
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (status === 'fail') navigate('/login', { replace: true })
  }, [navigate, status])

  if (status === 'loading') {
    return (
      <div className="section__inner" style={{ minHeight: '60vh', paddingTop: '2rem' }}>
        <p className="section__intro" style={{ margin: 0 }}>
          Checking your session…
        </p>
      </div>
    )
  }

  if (status !== 'ok') return null
  return <>{children}</>
}

