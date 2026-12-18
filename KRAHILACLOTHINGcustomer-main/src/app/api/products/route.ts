import { loadProducts } from '@/lib/catalog-server'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    return Response.json({ products: await loadProducts() }, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return Response.json({ error: 'Catalog temporarily unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
