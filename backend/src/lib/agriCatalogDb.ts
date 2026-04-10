import { AgriCatalogProductModel, type AgriCatalogCategory, type AgriCategoryLabel } from '../models/AgriCatalogProduct'

type AgriCatalogSpec = { label: string; value: string }

type AgriCatalogSeedProduct = {
  productId: string
  slug: string
  name: string
  shortDescription: string
  category: AgriCatalogCategory
  categoryLabel: AgriCategoryLabel
  unitLabel: string
  unitStep: number
  pricePerUnit: number
  imageSrc: string
  specs: AgriCatalogSpec[]
  highlights: string[]
  active?: boolean
  
}

// Source of truth for initial catalog: matches `src/data/agriProducts.ts` (frontend).
const INITIAL_AGRI_CATALOG: AgriCatalogSeedProduct[] = [
  {
    productId: 'paddy-red-samba-5kg',
    slug: 'red-samba-seed-5kg',
    name: 'Red Samba Paddy Seed (5 kg)',
    shortDescription:
      'Reliable germination and strong early vigor for Maha / Yala planting windows.',
    category: 'paddy-seeds',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    unitStep: 1,
    pricePerUnit: 2400,
    imageSrc: '/agri-products/paddy-red-samba.png',
    specs: [
      { label: 'Variety', value: 'Red Samba' },
      { label: 'Seed pack', value: '5 kg bag' },
      { label: 'Best for', value: 'Maha & Yala (paddy)' },
      { label: 'Storage', value: 'Cool, dry place' },
    ],
    highlights: ['Good early establishment', 'Suitable for nursery → transplant', 'Farm-ready procurement'],
  },
  {
    productId: 'paddy-keeri-samba-5kg',
    slug: 'keeri-samba-seed-5kg',
    name: 'Keeri Samba Paddy Seed (5 kg)',
    shortDescription:
      'Balanced tillering performance for paddy systems with consistent water management.',
    category: 'paddy-seeds',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    unitStep: 1,
    pricePerUnit: 2250,
    imageSrc: '/agri-products/paddy-keeri-samba.png',
    specs: [
      { label: 'Variety', value: 'Keeri Samba' },
      { label: 'Seed pack', value: '5 kg bag' },
      { label: 'Best for', value: 'Maha planting' },
      { label: 'Storage', value: 'Cool, dry place' },
    ],
    highlights: ['Stable tiller growth', 'Works well with recommended nutrient schedules', 'Quality-sealed packing'],
  },
  {
    productId: 'paddy-nadu-5kg',
    slug: 'nadu-seed-5kg',
    name: 'Nadu Paddy Seed (5 kg)',
    shortDescription:
      'For farmers looking for resilient growth under typical district conditions.',
    category: 'paddy-seeds',
    categoryLabel: 'Paddy Seeds',
    unitLabel: '5 kg bag',
    unitStep: 1,
    pricePerUnit: 2600,
    imageSrc: '/agri-products/paddy-nadu.png',
    specs: [
      { label: 'Variety', value: 'Nadu' },
      { label: 'Seed pack', value: '5 kg bag' },
      { label: 'Best for', value: 'Yala planting' },
      { label: 'Storage', value: 'Cool, dry place' },
    ],
    highlights: ['Strong root establishment', 'Good performance in managed fields', 'Consistent procurement'],
  },
  {
    productId: 'seed-sower-hand',
    slug: 'hand-seed-sower',
    name: 'Hand Seed Sower (1 unit)',
    shortDescription: 'Lightweight spreader for nurseries and small field preparation.',
    category: 'agri-tools',
    categoryLabel: 'Agricultural Tools',
    unitLabel: '1 unit',
    unitStep: 1,
    pricePerUnit: 9800,
    imageSrc: '/agri-products/hand-seed-sower.png',
    specs: [
      { label: 'Type', value: 'Hand spreader' },
      { label: 'Use', value: 'Seeds for nursery / small plots' },
      { label: 'Material', value: 'Reinforced body' },
      { label: 'Maintenance', value: 'Clean & dry after use' },
    ],
    highlights: ['Easy handling', 'Consistent distribution', 'Compact storage'],
  },
  {
    productId: 'soil-ph-meter-kit',
    slug: 'soil-ph-meter-kit',
    name: 'Soil pH Meter Kit (1 kit)',
    shortDescription: 'Quick readings to help guide fertilizer and soil amendments decisions.',
    category: 'agri-tools',
    categoryLabel: 'Agricultural Tools',
    unitLabel: '1 kit',
    unitStep: 1,
    pricePerUnit: 7200,
    imageSrc: '/agri-products/soil-ph-meter.png',
    specs: [
      { label: 'What it measures', value: 'Soil pH' },
      { label: 'Suitable for', value: 'Nursery & field samples' },
      { label: 'Kit includes', value: 'Meter + test solution' },
      { label: 'Maintenance', value: 'Rinse probe after use' },
    ],
    highlights: ['Faster soil checks', 'Better input decisions', 'Farmer-friendly demo kit'],
  },
]

export async function seedAgriCatalogIfEmpty(): Promise<void> {
  const count = await AgriCatalogProductModel.countDocuments()
  if (count > 0) return

  await AgriCatalogProductModel.insertMany(
    INITIAL_AGRI_CATALOG.map((p) => ({
      ...p,
      active: p.active ?? true,
      specs: Array.isArray(p.specs) ? p.specs : [],
      highlights: Array.isArray(p.highlights) ? p.highlights : [],
    })),
  )
}

