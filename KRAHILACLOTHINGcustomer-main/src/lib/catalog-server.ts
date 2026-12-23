import 'server-only'
import { createClient } from '@supabase/supabase-js'
import type { Product } from './catalog'

export async function loadProducts(): Promise<Product[]> {
  const client = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://xxdulxtarlppmeinglen.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_oV-YbsbLLtfE1GOBAJq4Vg_gkWZSlRv',
    { auth: { persistSession: false, autoRefreshToken: false } },
  )
  const stock = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('inventory').select('sku,product_id,size,color,qty').order('sku').range(offset, offset + 499)
    if (error) throw new Error('Unable to read shared inventory')
    stock.push(...(data || []))
    if (!data || data.length < 500) break
  }
  const products: Product[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('products').select('*')
      .order('created_at', { ascending: false }).order('id').range(offset, offset + 499)
    if (error) throw new Error('Unable to read products from Supabase')
    for (const row of data) {
      const image = row.image || '/assets/linen-ivory.jpg'
      products.push({
        id: /^\d+$/.test(row.id) ? Number(row.id) : row.id,
        name: row.name, category: row.category, price: Number(row.price),
        audience: row.presentation?.audience || 'Female',
        image: /^(https?:\/\/|data:image\/|\/)/.test(image) ? image : `/assets/${image}`,
        variants: stock.filter(item => item.product_id === row.id).map(item => ({ sku: item.sku, size: item.size, color: item.color, qty: item.qty })),
        colors: (row.colors || []).join(' · '), sizes: row.sizes || [],
        images: row.images || [], description: row.description || '', badge: row.badge,
        rating: row.presentation?.rating || 0, reviewCount: row.presentation?.reviewCount || 0,
        review: row.presentation?.review || { quote: '', author: '', location: '' },
      })
    }
    if (data.length < 500) return products
  }
}
