/* eslint react-refresh/only-export-components: off */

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
import { useAgriCatalog } from './AgriCatalogContext'

const STORAGE_PREFIX = 'govismart-agri-cart:'

export type AgriCartLine = {
  productId: string
  qtyUnits: number
}

type AgriCartContextValue = {
  lines: AgriCartLine[]
  addToCart: (productId: string, qtyUnits: number) => void
  setLineQty: (productId: string, qtyUnits: number) => void
  removeLine: (productId: string) => void
  clearCart: () => void
  stockByProductId: Record<string, number>
  totalUnits: number
  lineCount: number
  subtotalRs: number
  toastMessage: string | null
  dismissToast: () => void
  canUseCart: boolean
}

const AgriCartContext = createContext<AgriCartContextValue | null>(null)

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}${userId}`
}

function readStorage(userId: string): AgriCartLine[] {
  try {
    const raw = localStorage.getItem(storageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []

    return parsed
      .filter(
        (row): row is AgriCartLine =>
          row &&
          typeof row === 'object' &&
          typeof (row as AgriCartLine).productId === 'string' &&
          typeof (row as AgriCartLine).qtyUnits === 'number' &&
          (row as AgriCartLine).qtyUnits > 0,
      )
      .map((row) => ({
        productId: row.productId,
        qtyUnits: Math.min(9999, Math.max(1, row.qtyUnits)),
      }))
  } catch {
    return []
  }
}

function writeStorage(userId: string, lines: AgriCartLine[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(lines))
  } catch {
    /* ignore */
  }
}

export function AgriCartProvider({
  children,
  userId,
  authReady,
}: {
  children: ReactNode
  userId: string | null
  authReady: boolean
}) {
  const { getById } = useAgriCatalog()
  const [lines, setLines] = useState<AgriCartLine[]>([])
  const [stockByProductId, setStockByProductId] = useState<Record<string, number>>({})
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [hydrated, setHydrated] = useState(false)
  const userIdRef = useRef<string | null>(null)
  const hydratedRef = useRef(false)

  const canUseCart = authReady && !!userId
  useEffect(() => {
    userIdRef.current = userId
  }, [userId])

  const dismissToast = useCallback(() => setToastMessage(null), [])

  useEffect(() => {
    if (!authReady) {
      return
    }

    if (!userId) {
      queueMicrotask(() => {
        setLines([])
        setHydrated(true)
        hydratedRef.current = true
      })
      return
    }

    const id = userId
    queueMicrotask(() => {
      // Start hydration; we'll replace local contents if server cart has data.
      hydratedRef.current = false
      setHydrated(false)
    })

    const ac = new AbortController()
    void (async () => {
      try {
        const res = await fetch(apiUrl('/api/agri/cart'), { credentials: 'include', signal: ac.signal })
        const data = (await res.json().catch(() => null)) as { items?: unknown } | null

        if (ac.signal.aborted || userIdRef.current !== id) return

        const serverItems = Array.isArray(data?.items)
          ? (data!.items as unknown[])
              .filter(
                (row): row is AgriCartLine =>
                  Boolean(
                    row &&
                      typeof row === 'object' &&
                      typeof (row as AgriCartLine).productId === 'string' &&
                      typeof (row as AgriCartLine).qtyUnits === 'number' &&
                      (row as AgriCartLine).qtyUnits > 0,
                  ),
              )
              .map((row) => ({
                productId: (row as AgriCartLine).productId,
                qtyUnits: Math.min(9999, Math.max(1, (row as AgriCartLine).qtyUnits)),
              }))
          : []

        if (serverItems.length > 0) {
          queueMicrotask(() => {
            setLines(serverItems)
            writeStorage(id, serverItems)
            hydratedRef.current = true
            setHydrated(true)
          })
          return
        }

        const localItems = readStorage(id)
        queueMicrotask(() => {
          setLines(localItems)
          hydratedRef.current = true
          setHydrated(true)
        })

        // Best-effort: sync local cart into DB when user logs in.
        if (localItems.length > 0) {
          await fetch(apiUrl('/api/agri/cart'), {
            method: 'PUT',
            credentials: 'include',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: localItems }),
          }).catch(() => null)
        }
      } catch {
        if (ac.signal.aborted || userIdRef.current !== id) return
        const localItems = readStorage(id)
        queueMicrotask(() => {
          setLines(localItems.length > 0 ? localItems : [])
          hydratedRef.current = true
          setHydrated(true)
        })
      }
    })()

    return () => ac.abort()
  }, [authReady, userId])

  const loadStock = useCallback(async () => {
    if (!canUseCart) return
    try {
      const res = await fetch(apiUrl('/api/agri/stock'), { credentials: 'include' })
      const data = (await res.json().catch(() => null)) as
        | { products?: { productId: string; qtyUnits: number }[]; message?: string }
        | null
      if (!res.ok) return
      const next: Record<string, number> = {}
      for (const p of data?.products ?? []) next[p.productId] = p.qtyUnits
      setStockByProductId(next)
    } catch {
      // Non-fatal: checkout still validates stock on the server.
    }
  }, [canUseCart])

  useEffect(() => {
    if (!canUseCart) return
    void loadStock()
    const id = window.setInterval(() => void loadStock(), 10000)
    return () => window.clearInterval(id)
  }, [canUseCart, loadStock])

  useEffect(() => {
    if (!canUseCart || !userId || !hydrated) return
    writeStorage(userId, lines)
    if (!hydratedRef.current) return
    const t = window.setTimeout(() => {
      void fetch(apiUrl('/api/agri/cart'), {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: lines }),
      }).catch(() => null)
    }, 450)
    return () => window.clearTimeout(t)
  }, [lines, canUseCart, userId, hydrated])

  // If stock drops while user is in the app, clamp quantities.
  useEffect(() => {
    if (!canUseCart) return
    setLines((prev) => {
      let changed = false
      const next: AgriCartLine[] = []
      for (const l of prev) {
        const max = stockByProductId[l.productId]
        if (typeof max !== 'number') {
          next.push(l)
          continue
        }
        if (max < 1) {
          changed = true
          continue
        }
        const capped = Math.min(l.qtyUnits, max)
        if (capped !== l.qtyUnits) changed = true
        next.push({ ...l, qtyUnits: capped })
      }
      if (!changed) return prev
      return next
    })
  }, [stockByProductId, canUseCart])

  const addToCart = useCallback(
    (productId: string, qtyUnits: number) => {
      if (!authReady || !userId) return
      const q = Number.isFinite(qtyUnits) ? qtyUnits : 1
      const add = Math.min(9999, Math.max(1, q))

      const idx = lines.findIndex((l) => l.productId === productId)
      const current = idx === -1 ? 0 : lines[idx]!.qtyUnits
      const desired = current + add

      const product = getById(productId)
      const max = stockByProductId[productId]

      if (typeof max === 'number') {
        if (max < 1) {
          setToastMessage(`Out of stock${product ? `: ${product.name}` : ''}.`)
          return
        }
        if (desired > max) {
          const added = Math.max(0, max - current)
          if (added <= 0) {
            setToastMessage(product ? `Only ${max} available for ${product.name}.` : `Only ${max} available.`)
            return
          }
          const nextQty = current + added
          setToastMessage(
            product ? `Only ${max} available for ${product.name}. Added ${added}.` : `Only ${max} available. Added ${added}.`,
          )
          setLines((prev) => {
            const pidx = prev.findIndex((l) => l.productId === productId)
            if (pidx === -1) return [...prev, { productId, qtyUnits: nextQty }]
            const next = [...prev]
            next[pidx] = { productId, qtyUnits: nextQty }
            return next
          })
          return
        }
      }

      const nextQty = desired
      setToastMessage(product ? `Added ${add} × ${product.name} to your cart.` : 'Added to cart.')
      setLines((prev) => {
        const pidx = prev.findIndex((l) => l.productId === productId)
        if (pidx === -1) return [...prev, { productId, qtyUnits: nextQty }]
        const next = [...prev]
        next[pidx] = { productId, qtyUnits: nextQty }
        return next
      })
    },
    [authReady, userId, lines, stockByProductId, getById],
  )

  const setLineQty = useCallback(
    (productId: string, qtyUnits: number) => {
      if (!authReady || !userId) return
      const q = Number.isFinite(qtyUnits) ? qtyUnits : 1
      const product = getById(productId)
      const max = stockByProductId[productId]
      let nextQty = Math.min(9999, Math.max(1, q))
      if (typeof max === 'number') {
        if (max < 1) {
          setToastMessage(`Out of stock${product ? `: ${product.name}` : ''}.`)
          return
        }
        if (nextQty > max) {
          setToastMessage(product ? `Only ${max} available for ${product.name}.` : `Only ${max} available.`)
          nextQty = max
        }
      }
      setLines((prev) => {
        const idx = prev.findIndex((l) => l.productId === productId)
        if (idx === -1) return [...prev, { productId, qtyUnits: nextQty }]
        const next = [...prev]
        next[idx] = { productId, qtyUnits: nextQty }
        return next
      })
    },
    [authReady, userId, stockByProductId, getById],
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
    if (userId) writeStorage(userId, [])
    if (authReady && userId) {
      void fetch(apiUrl('/api/agri/cart'), {
        method: 'DELETE',
        credentials: 'include',
      }).catch(() => null)
    }
  }, [userId, authReady])

  useEffect(() => {
    if (!toastMessage) return
    const timer = window.setTimeout(() => setToastMessage(null), 4000)
    return () => window.clearTimeout(timer)
  }, [toastMessage])

  const { totalUnits, lineCount, subtotalRs } = useMemo(() => {
    let total = 0
    let sub = 0
    for (const line of lines) {
      const p = getById(line.productId)
      if (!p) continue
      total += line.qtyUnits
      sub += line.qtyUnits * p.pricePerUnit
    }

    return {
      totalUnits: total,
      lineCount: lines.length,
      subtotalRs: Math.round(sub * 100) / 100,
    }
  }, [lines, getById])

  const value = useMemo<AgriCartContextValue>(
    () => ({
      lines,
      addToCart,
      setLineQty,
      removeLine,
      clearCart,
      stockByProductId,
      totalUnits,
      lineCount,
      subtotalRs,
      toastMessage,
      dismissToast,
      canUseCart,
    }),
    [
      lines,
      addToCart,
      setLineQty,
      removeLine,
      clearCart,
      stockByProductId,
      totalUnits,
      lineCount,
      subtotalRs,
      toastMessage,
      dismissToast,
      canUseCart,
    ],
  )

  return <AgriCartContext.Provider value={value}>{children}</AgriCartContext.Provider>
}

export function useAgriCart() {
  const ctx = useContext(AgriCartContext)
  if (!ctx) throw new Error('useAgriCart must be used within AgriCartProvider')
  return ctx
}

