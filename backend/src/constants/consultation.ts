export const ALLOWED_DISTRICTS = [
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

export const ALLOWED_CATEGORIES = [
  'Soil testing & analysis - onsite',
  'Fertilizer guidance - online',
  'Pest & disease support - onsite',
  'Water/irrigation guidance - onsite',
  'Field visit & crop inspection - onsite',
  'awareness sessions - online',
] as const

export const TIME_SLOTS = [
  'Morning (9:00 - 11:00)',
  'Midday (11:00 - 1:00)',
  'Afternoon (1:00 - 3:00)',
] as const

export const SERVICE_TYPES = ['Online service', 'Onsite visit'] as const
