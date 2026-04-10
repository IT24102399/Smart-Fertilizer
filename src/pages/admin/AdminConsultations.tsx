import { NavLink, Navigate, Route, Routes } from 'react-router-dom'

import AdminConsultationOfficers from './AdminConsultationOfficers'
import AdminConsultationRequests from './AdminConsultationRequests'

export default function AdminConsultations() {
  return (
    <div className="admin-consultations">
      <div
        className="admin-machinery__tabs admin-consultations__tabs"
        role="tablist"
        aria-label="Consultation management sections"
      >
        <NavLink
          to="/admin/consultations/requests"
          role="tab"
          className={({ isActive }) =>
            `admin-machinery__tab${isActive ? ' admin-machinery__tab--active' : ''}`
          }
        >
          Service requests queue
        </NavLink>
        <NavLink
          to="/admin/consultations/officers"
          role="tab"
          className={({ isActive }) =>
            `admin-machinery__tab${isActive ? ' admin-machinery__tab--active' : ''}`
          }
        >
          Agricultural officers
        </NavLink>
      </div>
      <Routes>
        <Route index element={<Navigate to="requests" replace />} />
        <Route path="requests" element={<AdminConsultationRequests />} />
        <Route path="officers" element={<AdminConsultationOfficers />} />
      </Routes>
    </div>
  )
}
