import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { apiUrl } from '../apiBase'
import { getProductById } from '../data/fertilizerProducts'

const STORAGE_PREFIX = 'govismart-fertilizer-cart:'

export type CartLine = {
  productId: string
  qtyKg: number
}

type CartContextValue = {
  lines: CartLine[]
  addToCart: (productId: string, qtyKg: number) => void
  setLineQty: (productId: string, qtyKg: number) => void
  removeLine: (productId: string) => void
  clearCart: () => void
  stockByProductId: Record<string, number>
  totalQtyKg: number
  lineCount: number
  subtotalRs: number
  toastMessage: string | null
  dismissToast: () => void
  cartServerReady: boolean
  /** True when session is known and user is logged in — cart APIs are available. */
  canUseCart: boolean
}

const CartContext = createContext<CartContextValue | null>(null)

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`
}

function readStorage(userId: string): CartLine[] {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter(
        (row): row is CartLine =>
          row &&
          typeof row === 'object' &&
          typeof (row as CartLine).productId === 'string' &&
          typeof (row as CartLine).qtyKg === 'number' &&
          (row as CartLine).qtyKg > 0,
      )
      .map((row) => ({
        productId: row.productId,
        qtyKg: Math.min(9999, Math.max(0.5, row.qtyKg)),
      }))
  } catch {
    return []
  }
}

function writeStorage(userId: string, lines: CartLine[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(lines))
  } catch {
    /* ignore */
  }
}

function normalizeServerItems(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return []
  const out: CartLine[] = []
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue
    const productId = (row as { productId?: unknown }).productId
    const qtyKg = (row as { qtyKg?: unknown }).qtyKg
    if (typeof productId !== 'string' || typeof qtyKg !== 'number') continue
    if (!Number.isFinite(qtyKg) || qtyKg <= 0) continue
    out.push({
      productId,
      qtyKg: Math.min(9999, Math.max(0.5, qtyKg)),
    })
  }
  return out
}

async function putCartItems(items: CartLine[]) {
  await fetch(apiUrl('/api/fertilizer/cart'), {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  })
}

export function CartProvider({
  children,
  userId,
  authReady,
}: {
  children: ReactNode
  userId: string | null
  authReady: boolean
}) {
  const [lines, setLines] = useState<CartLine[]>([])
  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({})
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [cartServerReady, setCartServerReady] = useState(false)
  const hydrated = useRef(false)
  const userIdRef = useRef<string | null>(null)
  const dismissToast = useCallback(() => setToastMessage(null), [])

  const canUseCart = authReady && !!userId

  const loadStock = useCallback(async () => {
    if (!canUseCart) return
    try {
      const res = await fetch(apiUrl('/api/fertilizer/stock'), {
        credentials: 'include',
      })
      const data = (await res.json().catch(() => null)) as
        | { products?: { productId: string; qtyKg: number }[]; message?: string }
        | null
      if (!res.ok) return
      const next: Record<string, number> = {}
      for (const p of data?.products ?? []) next[p.productId] = p.qtyKg
      setStockByProductId(next)
    } catch {
      // Non-fatal: checkout still validates stock on the server.
    }
  }, [canUseCart])

  // Poll global stock while the user is on the app, so admin stock edits reflect quickly.
  useEffect(() => {
    if (!canUseCart) return
    void loadStock()
    const id = window.setInterval(() => void loadStock(), 10000)
    return () => window.clearInterval(id)
  }, [canUseCart, loadStock])

  // If admin reduces stock while the user is already in the cart, clamp quantities.
  useEffect(() => {
    if (!canUseCart) return
    setLines((prev) => {
      let changed = false
      const next: CartLine[] = []
      for (const l of prev) {
        const max = stockByProductId[l.productId]
        if (typeof max !== 'number') {
          next.push(l)
          continue
        }
        if (max < 0.5) {
          changed = true
          continue
        }
        const capped = Math.min(l.qtyKg, max)
        if (capped !== l.qtyKg) changed = true
        next.push({ ...l, qtyKg: capped })
      }
      if (!changed) return prev
      return next
    })
  }, [stockByProductId, canUseCart])

  useEffect(() => {
    userIdRef.current = userId
  }, [userId])

  useEffect(() => {
    if (!authReady) {
      setCartServerReady(false)
      hydrated.current = false
      return
    }

    if (!userId) {
      setLines([])
      hydrated.current = true
      setCartServerReady(true)
      return
    }

    const ac = new AbortController()
    hydrated.current = false
    setCartServerReady(false)

    ;(async () => {
      try {
        const res = await fetch(apiUrl('/api/fertilizer/cart'), {
          credentials: 'include',
          signal: ac.signal,
        })
        if (ac.signal.aborted || userIdRef.current !== userId) return

        const data = (await res.json().catch(() => null)) as { items?: unknown } | null
        const serverItems = normalizeServerItems(data?.items)
        const localItems = readStorage(userId)

        if (serverItems.length > 0) {
          setLines(serverItems)
          writeStorage(userId, serverItems)
        } else if (localItems.length > 0) {
          setLines(localItems)
          writeStorage(userId, localItems)
          await putCartItems(localItems)
        } else {
          setLines([])
        }
      } catch {
        if (ac.signal.aborted || userIdRef.current !== userId) return
        const localItems = readStorage(userId)
        setLines(localItems.length > 0 ? localItems : [])
      } finally {
        if (!ac.signal.aborted && userIdRef.current === userId) {
          hydrated.current = true
          setCartServerReady(true)
        }
      }
    })()

    return () => ac.abort()
  }, [authReady, userId])

  useEffect(() => {
    if (!authReady || !userId) return
    writeStorage(userId, lines)
    if (!hydrated.current) return
    const t = window.setTimeout(() => {
      void putCartItems(lines)
    }, 450)
    return () => window.clearTimeout(t)
  }, [lines, authReady, userId])

  const addToCart = useCallback(
    (productId: string, qtyKg: number) => {
      if (!authReady || !userId) return
      const q = Math.min(9999, Math.max(0.5, qtyKg))
      const max = stockByProductId[productId]

      const idx = lines.findIndex((l) => l.productId === productId)
      const current = idx === -1 ? 0 : lines[idx]!.qtyKg
      const desired = current + q

      if (typeof max === 'number') {
        if (max < 0.5) {
          const product = getProductById(productId)
          setToastMessage(`Out of stock${product ? `: ${product.name}` : ''}.`)
          return
        }
        if (desired > max) {
          const added = Math.max(0, max - current)
          if (added <= 0) {
            const product = getProductById(productId)
            setToastMessage(
              product ? `Only ${max} kg available for ${product.name}.` : `Only ${max} kg available.`,
            )
            return
          }

          const product = getProductById(productId)
          setToastMessage(
            product
              ? `Only ${max} kg available for ${product.name}. Added ${added} kg.`
              : `Only ${max} kg available. Added ${added} kg.`,
          )
          const nextQty = current + added
          setLines((prev) => {
            const pidx = prev.findIndex((l) => l.productId === productId)
            if (pidx === -1) return [...prev, { productId, qtyKg: nextQty }]
            const next = [...prev]
            next[pidx] = { productId, qtyKg: nextQty }
            return next
          })
          return
        }
      }

      const nextQty = desired
      setLines((prev) => {
        const pidx = prev.findIndex((l) => l.productId === productId)
        if (pidx === -1) return [...prev, { productId, qtyKg: nextQty }]
        const next = [...prev]
        next[pidx] = { productId, qtyKg: nextQty }
        return next
      })
      const product = getProductById(productId)
      setToastMessage(
        product ? `Added ${q} kg of ${product.name} to your cart.` : 'Added to cart.',
      )
    },
    [authReady, userId, stockByProductId, lines],
  )

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => setToastMessage(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  const setLineQty = useCallback(
    (productId: string, qtyKg: number) => {
      if (!authReady || !userId) return
      const q = Math.min(9999, Math.max(0.5, qtyKg))
      const max = stockByProductId[productId]
      if (typeof max === 'number') {
        if (max < 0.5) {
          const product = getProductById(productId)
          setToastMessage(`Out of stock${product ? `: ${product.name}` : ''}.`)
          return
        }
        if (q > max) {
          const product = getProductById(productId)
          setToastMessage(
            product
              ? `Only ${max} kg available for ${product.name}.`
              : `Only ${max} kg available.`
          )
        }
      }
      const capped = typeof max === 'number' ? Math.min(q, max) : q
      setLines((prev) => {
        const idx = prev.findIndex((l) => l.productId === productId)
        if (idx === -1) return [...prev, { productId, qtyKg: capped }]
        const next = [...prev]
        next[idx] = { productId, qtyKg: capped }
        return next
      })
    },
    [authReady, userId, stockByProductId],
  )

  const removeLine = useCallback(
    (productId: string) => {
      if (!authReady || !userId) return
      setLines((prev) => prev.filter((l) => l.productId !== productId))
    },
    [authReady, userId],
  )

  const clearCart = useCallback(() => {
    setLines([])
    if (userId) {
      writeStorage(userId, [])
      void putCartItems([])
    }
  }, [userId])

  const { totalQtyKg, lineCount, subtotalRs } = useMemo(() => {
    let totalKg = 0
    let sub = 0
    for (const line of lines) {
      const p = getProductById(line.productId)
      if (!p) continue
      totalKg += line.qtyKg
      sub += line.qtyKg * p.pricePerKg
    }
    return {
      totalQtyKg: totalKg,
      lineCount: lines.length,
      subtotalRs: Math.round(sub * 100) / 100,
    }
  }, [lines])

  const value = useMemo(
    () => ({
      lines,
      addToCart,
      setLineQty,
      removeLine,
      clearCart,
      stockByProductId,
      totalQtyKg,
      lineCount,
      subtotalRs,
      toastMessage,
      dismissToast,
      cartServerReady,
      canUseCart,
    }),
    [
      lines,
      addToCart,
      setLineQty,
      removeLine,
      clearCart,
      stockByProductId,
      totalQtyKg,
      lineCount,
      subtotalRs,
      toastMessage,
      dismissToast,
      cartServerReady,
      canUseCart,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
