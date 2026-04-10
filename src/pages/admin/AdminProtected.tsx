import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import AdminLayout from './AdminLayout'

export default function AdminProtected({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'loading' | 'ok' | 'fail'>('loading')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const res = await fetch(apiUrl('/api/admin/me'), { credentials: 'include' })
      if (cancelled) return
      setStatus(res.ok ? 'ok' : 'fail')
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (status === 'fail') navigate('/admin/login', { replace: true })
  }, [navigate, status])

  if (status === 'loading') {
    return (
      <div className="admin-shell admin-shell--loading">
        <p className="admin-shell__loadingText">Checking admin session…</p>
      </div>
    )
  }

  if (status !== 'ok') return null

  return <AdminLayout>{children}</AdminLayout>
}
