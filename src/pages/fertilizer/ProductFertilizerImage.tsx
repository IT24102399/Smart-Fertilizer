import { useState } from 'react'
import type { FertilizerProduct } from '../../data/fertilizerProducts'
import { FertilizerGlyph } from './FertilizerIcons'

type Variant = 'card' | 'detail' | 'cart'

export function ProductFertilizerImage({
  product,
  variant,
  className = '',
}: {
  product: FertilizerProduct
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
        <FertilizerGlyph product={product} />
      </div>
    )
  }

  return (
    <div className={`fs-productImg fs-productImg--${variant} ${className}`.trim()}>
      <img
        src={src}
        alt={`${product.name} — ${product.packKg} kg bag`}
        className="fs-productImg__img"
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </div>
  )
}
