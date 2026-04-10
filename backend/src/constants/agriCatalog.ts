export type AgriCategoryLabel = 'Paddy Seeds' | 'Agricultural Tools'

export const AGRI_CATALOG: Record<
  string,
  {
    name: string
    categoryLabel: AgriCategoryLabel
    unitLabel: string
    pricePerUnit: number
  }
> = {
  'paddy-red-samba-5kg': {
    name: 'Red Samba Paddy Seed (5 kg)',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    pricePerUnit: 2400,
  },
  'paddy-keeri-samba-5kg': {
    name: 'Keeri Samba Paddy Seed (5 kg)',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    pricePerUnit: 2250,
  },
  'paddy-nadu-5kg': {
    name: 'Nadu Paddy Seed (5 kg)',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    pricePerUnit: 2600,
  },
  'seed-sower-hand': {
    name: 'Hand Seed Sower (1 unit)',
    categoryLabel: 'Agricultural Tools',
    unitLabel: '1 unit',
    pricePerUnit: 9800,
  },
  'soil-ph-meter-kit': {
    name: 'Soil pH Meter Kit (1 kit)',
    categoryLabel: 'Agricultural Tools',
    unitLabel: '1 kit',
    pricePerUnit: 7200,
  },
}

export const AGRI_DELIVERY_RS = 350

export function isKnownAgriProductId(productId: string) {
  return typeof AGRI_CATALOG[productId] !== 'undefined'
}

