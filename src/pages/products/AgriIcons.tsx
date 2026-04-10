import type { AgriProduct } from '../../data/agriProducts'

export function AgriGlyph({ product }: { product: AgriProduct }) {
  if (product.category === 'paddy-seeds') {
    return (
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 2c2.5 2.5 2.5 6 0 8-2.5-2-2.5-5.5 0-8Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 10c3-1 6 1 8 4-3 0-6 1-8 4V10Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 14c-2-1-5 0-8 1 1-3 4-6 8-6v5Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M12 22V10"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M14.7 6.3a4 4 0 0 0-5.6 5.6L4 16.9 7.1 20l5-5.1a4 4 0 0 0 5.6-5.6l-3 3-2-2 2-3Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M6 18l-2 2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

