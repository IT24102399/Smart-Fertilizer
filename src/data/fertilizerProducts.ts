export type FertilizerCategory = 'nitrogen' | 'phosphorus' | 'potassium'

export type FertilizerProduct = {
  id: string
  slug: string
  name: string
  shortDescription: string
  category: FertilizerCategory
  categoryLabel: string
  packKg: number
  priceTotal: number
  pricePerKg: number
  /** Public URL under /public, e.g. /fertilizer-products/urea.png */
  imageSrc: string
  nutrientSummary: string
  benefits: string[]
  application: string
  specs: { label: string; value: string }[]
}

export const FERTILIZER_PRODUCTS: FertilizerProduct[] = [
  {
    id: 'urea-46',
    slug: 'urea-46-n',
    name: 'Urea (46% N)',
    shortDescription:
      'High nitrogen fertilizer essential for paddy vegetative growth. Promotes healthy leaf development and tillering. Ideal for top dressing during early growth stages.',
    category: 'nitrogen',
    categoryLabel: 'Nitrogen',
    packKg: 50,
    priceTotal: 18000,
    pricePerKg: 360,
    imageSrc: '/fertilizer-products/urea.png',
    nutrientSummary: 'Nitrogen — 50kg',
    benefits: [
      'Promotes healthy leaf growth and tillering',
      'Ideal for top dressing during early growth stages',
      'Supports strong vegetative development in paddy',
    ],
    application:
      'Apply according to recommended rates for paddy cultivation. Best used during the appropriate growth stage—nitrogen for vegetative growth, phosphorus at establishment, and potassium during grain filling. Store in a cool, dry place away from moisture. Use appropriate safety gear when handling.',
    specs: [
      { label: 'Product name', value: 'Urea (46% N)' },
      { label: 'Type', value: 'Nitrogen' },
      { label: 'Weight / pack size', value: '50kg' },
      { label: 'Price', value: 'Rs. 18000.00 per 50kg bag (Rs. 360.00 per kg)' },
    ],
  },
  {
    id: 'tsp-46',
    slug: 'triple-super-phosphate',
    name: 'Triple Super Phosphate (TSP)',
    shortDescription:
      'Phosphorus-rich fertilizer (46% P₂O₅) crucial for root development and early establishment of paddy plants. Enhances flowering and grain formation.',
    category: 'phosphorus',
    categoryLabel: 'Phosphorus',
    packKg: 50,
    priceTotal: 16000,
    pricePerKg: 320,
    imageSrc: '/fertilizer-products/tsp.png',
    nutrientSummary: 'Phosphorus — 50kg',
    benefits: [
      'Strong root development and early crop establishment',
      'Supports flowering and grain formation in paddy',
      'High analysis phosphorus for efficient application',
    ],
    application:
      'Apply according to recommended rates for paddy cultivation. Best used during the appropriate growth stage—nitrogen for vegetative growth, phosphorus at establishment, and potassium during grain filling. Store in a cool, dry place away from moisture. Use appropriate safety gear when handling.',
    specs: [
      { label: 'Product name', value: 'Triple Super Phosphate (TSP)' },
      { label: 'Type', value: 'Phosphorus (46% P₂O₅)' },
      { label: 'Weight / pack size', value: '50kg' },
      { label: 'Price', value: 'Rs. 16000.00 per 50kg bag (Rs. 320.00 per kg)' },
    ],
  },
  {
    id: 'mop-60',
    slug: 'muriate-of-potash',
    name: 'Muriate of Potash (MOP)',
    shortDescription:
      'Potassium fertilizer (60% K₂O) vital for paddy grain filling, disease resistance, and water regulation. Essential for quality rice production.',
    category: 'potassium',
    categoryLabel: 'Potassium',
    packKg: 50,
    priceTotal: 15000,
    pricePerKg: 300,
    imageSrc: '/fertilizer-products/mop.png',
    nutrientSummary: 'Potassium — 50kg',
    benefits: [
      'Improves grain filling and overall yield quality',
      'Helps disease resistance and water regulation in paddy',
      'Essential for balanced nutrition with N and P',
    ],
    application:
      'Apply according to recommended rates for paddy cultivation. Best used during the appropriate growth stage—nitrogen for vegetative growth, phosphorus at establishment, and potassium during grain filling. Store in a cool, dry place away from moisture. Use appropriate safety gear when handling.',
    specs: [
      { label: 'Product name', value: 'Muriate of Potash (MOP)' },
      { label: 'Type', value: 'Potassium (60% K₂O)' },
      { label: 'Weight / pack size', value: '50kg' },
      { label: 'Price', value: 'Rs. 15000.00 per 50kg bag (Rs. 300.00 per kg)' },
    ],
  },
]

export function getProductBySlug(slug: string): FertilizerProduct | undefined {
  return FERTILIZER_PRODUCTS.find((p) => p.slug === slug)
}

export function getProductById(id: string): FertilizerProduct | undefined {
  return FERTILIZER_PRODUCTS.find((p) => p.id === id)
}
