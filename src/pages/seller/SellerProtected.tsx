import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import SellerLayout from './SellerLayout'

export default function SellerProtected({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [status, setStatus] = useState<'loading' | 'ok' | 'fail'>('loading')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(apiUrl('/api/seller/me'), { credentials: 'include' })
        if (cancelled) return
        setStatus(res.ok ? 'ok' : 'fail')
      } catch {
        if (cancelled) return
        setStatus('fail')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (status === 'fail') navigate('/seller/login', { replace: true })
  }, [navigate, status])

  if (status === 'loading') {
    return (
      <div className="admin-shell admin-shell--loading">
        <p className="admin-shell__loadingText">Checking seller session…</p>
      </div>
    )
  }

  if (status !== 'ok') return null

  return <SellerLayout>{children}</SellerLayout>
}

