import { useState } from 'react'
import type { AgriProduct } from '../../data/agriProducts'

import { AgriGlyph } from './AgriIcons'

type Variant = 'card' | 'detail' | 'cart'

export function ProductAgriImage({
  product,
  variant,
  className = '',
}: {
  product: AgriProduct
  variant: Variant
  className?: string
}) {
  const [failed, setFailed] = useState(false)
  const src = product.imageSrc

  if (!src || failed) {
    return (
      <div
        className={`fs-productImg fs-productImg--fallback fs-productImg--${variant} ${className}`.trim()}
        aria-hidden
      >
        <AgriGlyph product={product} />
      </div>
    )
  }

  return (
    <div className={`fs-productImg fs-productImg--${variant} ${className}`.trim()}>
      <img
        src={src}
        alt={`${product.name} — ${product.unitLabel}`}
        className="fs-productImg__img"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </div>
  )
}

