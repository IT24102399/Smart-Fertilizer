import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import NotificationBell from '../../components/NotificationBell'

export default function SellerLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()

  const isDashboard = location.pathname.startsWith('/seller/dashboard')
  const isSubmissions = location.pathname.startsWith('/seller/submissions')
  const isContact = location.pathname.startsWith('/seller/contact')

  const title = isContact
    ? 'Contact'
    : isSubmissions
      ? 'My submissions'
      : isDashboard
        ? 'Seller dashboard'
        : 'Seller'

  async function logout() {
    await fetch(apiUrl('/api/seller/logout'), { method: 'POST', credentials: 'include' })
    navigate('/seller/login', { replace: true })
  }

  return (
    <div className="admin-shell">
      <aside className="admin-shell__aside" aria-label="Seller navigation">
        <div className="admin-shell__brand">
          <span className="admin-shell__brandName">GoviSmart</span>
          <span className="admin-shell__brandMeta">Seller</span>
        </div>

        <nav className="admin-shell__nav">
          <Link
            className={location.pathname === '/' ? 'admin-shell__navLink admin-shell__navLink--active' : 'admin-shell__navLink'}
            to="/"
          >
            Home
          </Link>
          <Link
            className={
              isDashboard
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/seller/dashboard"
          >
            Dashboard
          </Link>
          <Link
            className={
              isSubmissions
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/seller/submissions"
          >
            My submissions
          </Link>
          <Link
            className={
              isContact
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/seller/contact"
          >
            Contact
          </Link>
        </nav>
      </aside>

      <div className="admin-shell__body">
        <header className="admin-shell__top">
          <h1 className="admin-shell__title">{title}</h1>
          <div className="admin-shell__actions">
            <NotificationBell apiBasePath="/api/seller/notifications" variant="admin" />
            <Link className="admin-shell__link" to="/">
              View site
            </Link>
            <button type="button" className="admin-shell__logout" onClick={logout}>
              Log out
            </button>
          </div>
        </header>
        <div className="admin-shell__content">{children}</div>
      </div>
    </div>
  )
}

