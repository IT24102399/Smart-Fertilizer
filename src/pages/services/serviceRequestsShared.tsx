import { Link } from 'react-router-dom'

export type ConsultationRequestRow = {
  id: string
  date: string
  timeSlot: string
  district: string
  category: string
  serviceType: string
  contactName: string
  phone: string
  email: string
  address: string
  notes: string
  urgentPestOutbreak: boolean
  assignedAgentName?: string
  status: string
  createdAt: string
  updatedAt?: string
}

export type OfficerDetail = {
  id: string
  name: string
  phone: string
  email: string
  specializations: string[]
}

export type DocMeta = { id: string; originalName: string; mimeType: string; uploadedAt: string }

export type RequestDetail = {
  id: string
  date: string
  timeSlot: string
  district: string
  category: string
  serviceType: string
  contactName: string
  phone: string
  email: string
  address: string
  notes: string
  urgentPestOutbreak: boolean
  status: string
  rawStatus: string
  assignedAgentName: string
  officerInstructions: string
  meetingUrl: string
  officer: OfficerDetail | null
  documents: DocMeta[]
}

export type MachineryRentalRow = {
  id: string
  equipmentId?: string
  equipmentLabel?: string
  equipmentType: string
  startDate: string
  durationDays: number
  quantity?: number
  dailyRate?: number
  estimatedTotal?: number
  preferredTime: string
  district: string
  contactName: string
  phone: string
  email: string
  farmAddress: string
  notes: string
  status: string
  createdAt?: string
  updatedAt?: string
}

export const CATEGORY_SHORT: Record<string, string> = {
  'Soil testing & analysis - onsite': 'Soil testing',
  'Fertilizer guidance - online': 'Fertilizer guidance',
  'Pest & disease support - onsite': 'Pest support',
  'Water/irrigation guidance - onsite': 'Irrigation guidance',
  'Field visit & crop inspection - onsite': 'Field visit',
  'awareness sessions - online': 'Awareness session',
}

export function ClipboardIcon() {
  return (
    <span className="services-request__requestsIconWrap" aria-hidden>
      <svg
        className="services-request__requestsIcon"
        width={18}
        height={18}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M9 12h6M9 16h6" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      </svg>
    </span>
  )
}

export function MachineryNavIcon() {
  return (
    <span className="services-request__requestsIconWrap" aria-hidden>
      <svg
        className="services-request__requestsIcon"
        width={18}
        height={18}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 16h2l1-4h10l1 4h2v2H4v-2z"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <circle cx={8} cy={20} r={1.5} stroke="currentColor" strokeWidth={2} />
        <circle cx={16} cy={20} r={1.5} stroke="currentColor" strokeWidth={2} />
      </svg>
    </span>
  )
}

export function formatCategoryShort(category: string) {
  return CATEGORY_SHORT[category] ?? category
}

export function formatServiceTypeShort(serviceType: string) {
  if (serviceType === 'Onsite visit') return 'Onsite'
  if (serviceType === 'Online service') return 'Online'
  return serviceType
}

export function formatTableDate(r: ConsultationRequestRow) {
  const d = r.createdAt ? new Date(r.createdAt) : null
  if (d && !Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
    const [y, m, day] = r.date.split('-').map(Number)
    const parsed = new Date(y, m - 1, day)
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed)
  }
  return r.date
}

export function statusDisplay(
  status: string,
): { label: string; badge: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' } {
  switch (status) {
    case 'pending':
      return { label: 'Pending', badge: 'pending' }
    case 'assigned':
    case 'in_review':
      return { label: 'Assigned', badge: 'assigned' }
    case 'in_progress':
      return { label: 'In progress', badge: 'in_progress' }
    case 'completed':
      return { label: 'Completed', badge: 'completed' }
    case 'cancelled':
      return { label: 'Cancelled', badge: 'cancelled' }
    default:
      return { label: status, badge: 'pending' }
  }
}

export function canCancel(status: string) {
  return !['completed', 'cancelled', 'in_progress'].includes(status)
}

export function rentalStatusDisplay(
  status: string,
): { label: string; badge: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled' } {
  switch (status) {
    case 'pending':
      return { label: 'Pending', badge: 'pending' }
    case 'confirmed':
      return { label: 'Confirmed', badge: 'assigned' }
    case 'completed':
      return { label: 'Completed', badge: 'completed' }
    case 'cancelled':
      return { label: 'Cancelled', badge: 'cancelled' }
    default:
      return { label: status, badge: 'pending' }
  }
}

export function canCancelRental(status: string) {
  return status === 'pending'
}

export function machineryEquipmentDisplay(r: MachineryRentalRow) {
  return r.equipmentLabel ?? r.equipmentType ?? r.equipmentId ?? '—'
}

export function formatRentalTableDate(r: MachineryRentalRow) {
  const d = r.createdAt ? new Date(r.createdAt) : null
  if (d && !Number.isNaN(d.getTime())) {
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(d)
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(r.startDate)) {
    const [y, m, day] = r.startDate.split('-').map(Number)
    const parsed = new Date(y, m - 1, day)
    return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(parsed)
  }
  return r.startDate
}

export function ServiceRequestsHubNav() {
  return (
    <div className="services-request__pageNav services-request__pageNav--split">
      <div className="services-request__pageNavLinks">
        <Link to="/services/consultation" className="services-request__requestsLink services-request__requestsLink--emphasis">
          <ClipboardIcon />
          <span>New consultation</span>
          <span className="services-request__requestsChevron" aria-hidden>
            →
          </span>
        </Link>
        <Link to="/services/machinery" className="services-request__requestsLink services-request__requestsLink--emphasis">
          <MachineryNavIcon />
          <span>New machinery rental</span>
          <span className="services-request__requestsChevron" aria-hidden>
            →
          </span>
        </Link>
      </div>
      <Link to="/services" className="services-request__backLink">
        ← Back to services
      </Link>
    </div>
  )
}
