import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { apiUrl } from '../../apiBase'
import NotificationBell from '../../components/NotificationBell'

export default function AdminLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const location = useLocation()

  const isSellerApprovals = location.pathname.startsWith('/admin/sellers/product-approvals')
  const isSellerList = location.pathname === '/admin/sellers'
  const isUsers = location.pathname.startsWith('/admin/users')
  const isConsultations = location.pathname.startsWith('/admin/consultations')
  const isMachinery = location.pathname.startsWith('/admin/machinery-rentals')
  const isEngagement = location.pathname.startsWith('/admin/engagement')
  const isFertilizerOrders = location.pathname.startsWith('/admin/fertilizer-orders')
  const isAgriProducts = location.pathname.startsWith('/admin/agri-products')
  const title = isSellerApprovals
    ? 'Seller product approvals'
    : isSellerList
      ? 'Seller management'
      : isUsers
      ? 'User management'
      : isConsultations
        ? 'Consultation management'
        : isMachinery
          ? 'Machinery & Equipment rental management'
          : isEngagement
            ? 'Customer feedback, Inquiries & Reviews'
            : isFertilizerOrders
              ? 'Fertilizer orders'
              : isAgriProducts
                ? 'Seeds & Agri Tools'
                : 'Admin'

  async function logout() {
    await fetch(apiUrl('/api/admin/logout'), { method: 'POST', credentials: 'include' })
    navigate('/admin/login', { replace: true })
  }

  return (
    <div className="admin-shell">
      <aside className="admin-shell__aside" aria-label="Admin navigation">
        <div className="admin-shell__brand">
          <span className="admin-shell__brandName">GoviSmart</span>
          <span className="admin-shell__brandMeta">Admin</span>
        </div>
        <nav className="admin-shell__nav">
          <Link
            className={
              isUsers
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/users"
          >
            User management
          </Link>
          <Link
            className={
              isSellerList
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/sellers"
          >
            Seller management
          </Link>
          <Link
            className={
              isSellerApprovals
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/sellers/product-approvals"
          >
            Seller product approvals
          </Link>
          <Link
            className={
              isConsultations
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/consultations/requests"
          >
            Consultation Service Management
          </Link>
          <Link
            className={
              isMachinery
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/machinery-rentals"
          >
            Machinery &amp; Equipment rentals
          </Link>
          <Link
            className={
              isFertilizerOrders
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/fertilizer-orders"
          >
            Fertilizer orders
          </Link>
          <Link
            className={
              isAgriProducts
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/agri-products"
          >
            Seeds &amp; Agri Tools
          </Link>
          <Link
            className={
              isEngagement
                ? 'admin-shell__navLink admin-shell__navLink--active'
                : 'admin-shell__navLink'
            }
            to="/admin/engagement"
          >
            Customer feedback, Inquiries & Reviews
          </Link>
        </nav>
      </aside>
      <div className="admin-shell__body">
        <header className="admin-shell__top">
          <h1 className="admin-shell__title">{title}</h1>
          <div className="admin-shell__actions">
            <NotificationBell apiBasePath="/api/admin/notifications" variant="admin" />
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
