import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { apiUrl } from '../apiBase'
import type { AgriProduct } from '../data/agriProducts'

type AgriCatalogContextValue = {
  products: AgriProduct[]
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  getById: (id: string) => AgriProduct | undefined
  getBySlug: (slug: string) => AgriProduct | undefined
}

const AgriCatalogContext = createContext<AgriCatalogContextValue | null>(null)

export function AgriCatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<AgriProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const inFlightRef = useRef<Promise<void> | null>(null)

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products])
  const productBySlug = useMemo(() => new Map(products.map((p) => [p.slug, p])), [products])

  const refresh = useCallback(async () => {
    if (inFlightRef.current) return inFlightRef.current

    const task = (async () => {
      setLoading(true)
      setError(null)
      const ac = new AbortController()
      try {
        const res = await fetch(apiUrl('/api/agri/products'), {
          signal: ac.signal,
          credentials: 'include',
        })
        const data = (await res.json().catch(() => null)) as { products?: AgriProduct[]; message?: string } | null

        if (!res.ok) {
          setError(data?.message ?? 'Could not load agri products.')
          setProducts([])
          return
        }

        const next = Array.isArray(data?.products) ? data!.products : []
        setProducts(next)
      } catch (e) {
        if (ac.signal.aborted) return
        setError(e instanceof Error ? e.message : 'Could not load agri products.')
        setProducts([])
      } finally {
        setLoading(false)
      }
    })()

    inFlightRef.current = task
    try {
      await task
    } finally {
      inFlightRef.current = null
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const value = useMemo<AgriCatalogContextValue>(
    () => ({
      products,
      loading,
      error,
      refresh,
      getById: (id) => productById.get(id),
      getBySlug: (slug) => productBySlug.get(slug),
    }),
    [products, loading, error, refresh, productById, productBySlug],
  )

  return <AgriCatalogContext.Provider value={value}>{children}</AgriCatalogContext.Provider>
}

export function useAgriCatalog() {
  const ctx = useContext(AgriCatalogContext)
  if (!ctx) throw new Error('useAgriCatalog must be used within AgriCatalogProvider')
  return ctx
}

