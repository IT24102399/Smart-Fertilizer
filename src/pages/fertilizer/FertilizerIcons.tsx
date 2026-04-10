import type { FertilizerProduct } from '../../data/fertilizerProducts'

export function FertilizerGlyph({ product }: { product: FertilizerProduct }) {
  if (product.category === 'nitrogen') {
    return (
      <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path
          d="M24 42c-4-12-2-22 6-30M24 42c4-12 2-22-6-30M24 12v30"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <ellipse cx="24" cy="10" rx="6" ry="3" fill="currentColor" opacity="0.35" />
      </svg>
    )
  }
  if (product.category === 'phosphorus') {
    return (
      <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
        <path
          d="M24 40V20M18 26c4-8 12-8 16 0M20 34h8"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="24" cy="14" r="5" fill="currentColor" opacity="0.35" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path
        d="M14 38c4-16 8-24 20-28M14 38h20"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M28 12c6 4 8 10 6 18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.6"
      />
    </svg>
  )
}
