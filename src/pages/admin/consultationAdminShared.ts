export const CONSULTATION_DISTRICTS = [
  'Colombo',
  'Gampaha',
  'Kalutara',
  'Kandy',
  'Matale',
  'Nuwara Eliya',
  'Galle',
  'Matara',
  'Hambantota',
  'Jaffna',
  'Kilinochchi',
  'Mannar',
  'Vavuniya',
  'Mullaitivu',
  'Batticaloa',
  'Ampara',
  'Trincomalee',
  'Kurunegala',
  'Puttalam',
  'Anuradhapura',
  'Polonnaruwa',
  'Badulla',
  'Monaragala',
  'Ratnapura',
  'Kegalle',
] as const

export const CONSULTATION_CATEGORIES = [
  'Soil testing & analysis - onsite',
  'Fertilizer guidance - online',
  'Pest & disease support - onsite',
  'Water/irrigation guidance - onsite',
  'Field visit & crop inspection - onsite',
  'awareness sessions - online',
] as const

export const CATEGORY_SHORT: Record<string, string> = {
  'Soil testing & analysis - onsite': 'Soil testing',
  'Fertilizer guidance - online': 'Fertilizer guidance',
  'Pest & disease support - onsite': 'Pest support',
  'Water/irrigation guidance - onsite': 'Irrigation guidance',
  'Field visit & crop inspection - onsite': 'Field visit',
  'awareness sessions - online': 'Awareness session',
}

export type ConsultDoc = {
  id: string
  originalName: string
  mimeType: string
  uploadedAt?: string
}

export type ConsultRow = {
  id: string
  date: string
  timeSlot: string
  district: string
  category: string
  serviceType: string
  contactName: string
  phone: string
  email: string
  urgentPestOutbreak: boolean
  status: string
  rawStatus: string
  assignedOfficerId: string | null
  assignedAgentName: string
  officerInstructions: string
  meetingUrl: string
  documents?: ConsultDoc[]
  createdAt?: string
}

export type OfficerRow = {
  id: string
  name: string
  specializations: string[]
  phone: string
  email: string
  notes: string
  active: boolean
  districts: string[]
  serviceTypes: string[]
  maxConcurrentRequests: number
  openRequestCount: number
  availability: 'available' | 'busy'
}

export type EligibleOfficerOption = {
  id: string
  name: string
  openRequestCount: number
  maxConcurrentRequests: number
  availability: 'available' | 'busy'
}

export type ConsultationStats = {
  pendingRequests: number
  assignedToday: number
  completedThisMonth: number
  activeOfficers: number
}

export function formatSpecializations(specs: string[]) {
  return specs.map((s) => CATEGORY_SHORT[s] ?? s).join(', ')
}

export function serviceShort(s: string) {
  if (s === 'Onsite visit') return 'Onsite'
  if (s === 'Online service') return 'Online'
  return s
}

export function consultationStatusLabel(raw: string) {
  switch (raw) {
    case 'pending':
      return 'Pending'
    case 'assigned':
    case 'in_review':
      return 'Assigned'
    case 'in_progress':
      return 'In progress'
    case 'completed':
      return 'Completed'
    case 'cancelled':
      return 'Cancelled'
    default:
      return raw
  }
}
