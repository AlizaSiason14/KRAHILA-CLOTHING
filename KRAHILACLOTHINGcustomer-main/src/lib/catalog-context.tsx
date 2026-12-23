'use client'
import { createContext, ReactNode, useContext, useEffect, useState } from 'react'
import type { Product } from './catalog'
import { CatalogLoading } from '@/components/CatalogLoading'

const CatalogContext = createContext<Product[]>([])
export const useCatalog = () => useContext(CatalogContext)

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let cancelled = false
    let pending = false
    async function refresh() {
      if (pending) return
      pending = true
      try {
        const response = await fetch('/api/products', { cache: 'no-store' })
        if (!response.ok) throw new Error('Unable to refresh products. Please retry shortly.')
        const data = await response.json()
        if (!cancelled) { setProducts(data.products); setError('') }
      } catch (error) {
        if (!cancelled) setError(error instanceof Error ? error.message : 'Catalog unavailable')
      } finally { pending = false }
    }
    void refresh()
    const interval = window.setInterval(refresh, 5000)
    window.addEventListener('focus', refresh)
    return () => { cancelled = true; window.clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [])
  return <>
    {error && <p className="section" role="alert">{error}</p>}
    {products === null ? <CatalogLoading /> :
      products.length === 0 ? <p className="section">No products are currently available.</p> :
      <CatalogContext.Provider value={products}>{children}</CatalogContext.Provider>}
  </>
}
